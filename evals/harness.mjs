// Shared plumbing for evals/run.mjs and evals/compare.mjs: loading the mod's hooks from any folder,
// the judge call with retries, the one-at-a-time lock for rewriter calls, and a small worker pool.
import { existsSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const root = join(dirname(fileURLToPath(import.meta.url)), '..')

let isResolverInstalled = false

/** The mod imports its own files as `./x.js`; map those to the `.ts` sources, wherever the folder is. */
export const installResolver = () => {
  if (isResolverInstalled) return
  isResolverInstalled = true
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL) {
        const ts = new URL(specifier.replace(/\.js$/, '.ts'), context.parentURL)
        if (existsSync(fileURLToPath(ts))) return next(ts.href, context)
      }
      return next(specifier, context)
    },
  })
}

/** Loads the gate, guard, client and system prompt from a `hooks/` folder. */
export const loadHooks = async dir => {
  installResolver()
  const load = file => import(pathToFileURL(join(dir, file)).href)
  const [{ shouldRewrite }, { acceptRewrite, parseResponse }, { optimize }, { SYSTEM_PROMPT }] = await Promise.all([
    load('gate.ts'),
    load('guard.ts'),
    load('client.ts'),
    load('system-prompt.ts'),
  ])
  return { shouldRewrite, acceptRewrite, parseResponse, optimize, SYSTEM_PROMPT }
}

export const loadJudge = () => import(pathToFileURL(join(root, 'evals/judge.ts')).href)
export const loadStats = () => import(pathToFileURL(join(root, 'evals/stats.ts')).href)
export const loadSlices = () => import(pathToFileURL(join(root, 'evals/slices.ts')).href)
export const loadAdoption = () => import(pathToFileURL(join(root, 'evals/adoption.ts')).href)
export const loadBatch = () => import(pathToFileURL(join(root, 'evals/batch.ts')).href)
export const loadSignIn = () => import(pathToFileURL(join(root, 'evals/sign-in.ts')).href)

/** How long a judge batch may run before it is canceled; most end within minutes, the API allows a day. */
export const BATCH_WAIT_MS = 60 * 60 * 1000

/** The judge's transport: one batch per phase (the default), or one call at a time for a quick check. */
export const JUDGE_MODES = ['batch', 'direct']

export const deps = {
  fetch: async (url, init) => {
    const res = await fetch(url, init)
    return { status: res.status, headers: Object.fromEntries(res.headers), text: await res.text() }
  },
  sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  timeout: (ms, signal) =>
    new Promise(resolve => {
      const id = setTimeout(resolve, ms)
      signal.addEventListener('abort', () => clearTimeout(id))
    }),
  now: async () => Date.now(),
}

/**
 * How this run signs in to the API: with ANTHROPIC_API_KEY when it is set, as the SDK does, otherwise with
 * Workload Identity Federation (evals/sign-in.ts) when its variables are set. Returns undefined with neither.
 * `ready()` settles once there is a token for the next call, so a renewal never counts against the mod's
 * 6.5 second deadline. The SDK's TokenCache renews from 120 seconds before the token expires and makes parallel
 * callers share one exchange. The SDK is installed by eval.yml only: a run with a key needs no package.
 */
export const createSignIn = async (env = process.env, warn = console.error) => {
  const apiKey = env.ANTHROPIC_API_KEY ?? ''
  if (apiKey !== '') return { apiKey, api: deps, ready: async () => {} }
  const { githubIdentityToken, readFederation, withAccessToken, withRetries } = await loadSignIn()
  const federation = readFederation(env)
  if (federation === undefined) return undefined

  const sdk = createRequire(join(root, 'tools/sign-in/package.json'))
  const { oidcFederationProvider } = sdk('@anthropic-ai/sdk/lib/credentials/oidc-federation')
  const { TokenCache } = sdk('@anthropic-ai/sdk/lib/credentials/token-cache')
  const exchange = oidcFederationProvider({
    identityTokenProvider: githubIdentityToken(deps.fetch, federation),
    federationRuleId: federation.federationRuleId,
    organizationId: federation.organizationId,
    serviceAccountId: federation.serviceAccountId,
    workspaceId: federation.workspaceId,
    baseURL: 'https://api.anthropic.com',
    fetch,
  })
  const tokens = new TokenCache(withRetries(exchange, deps.sleep), error =>
    warn(`Renewing the sign-in failed, trying again: ${error.message}`),
  )
  const ready = () => tokens.getToken()
  return { apiKey: '', api: { ...deps, fetch: withAccessToken(deps.fetch, ready) }, ready }
}

/** Runs `fn` over `items` with `size` in flight at once and returns the results in order. */
export const pool = async (items, fn, size = 4) => {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      for (let i = next++; i < items.length; i = next++) out[i] = await fn(items[i], i)
    }),
  )
  return out
}

/**
 * A lock for rewriter calls: `limit` run at once (default one). The mod's client has a 6.5 second
 * deadline, and a call that shares the network with others can miss it, which a user's single prompt
 * would not, so the runner keeps this at one.
 */
export const createLock = (limit = 1) => {
  let active = 0
  const waiting = []
  const release = () => {
    active -= 1
    const next = waiting.shift()
    if (next) next()
  }
  return async fn => {
    if (active >= limit) await new Promise(resolve => waiting.push(resolve))
    active += 1
    try {
      return await fn()
    } finally {
      release()
    }
  }
}

/**
 * The judge: one judgment, or `repeat` of them. "better" needs every repeat to say better and any
 * "worse" wins, so a split verdict can only make a result less favourable. `stats` counts calls,
 * calls that thought and output tokens, for the run summary.
 *
 * With `mode` "batch" (the default), `judge()` only queues its calls and `flush()` sends everything
 * queued as one Message Batch (evals/batch.ts), so a caller starts every judgment, then flushes, then
 * awaits them. A request the batch did not answer (errored, canceled, expired, or the whole batch
 * failed) is asked once more directly. With "direct", each call goes out at once, at most four at a time, and `flush()` does nothing.
 */
export const createJudge = async ({ apiKey, api = deps, effort, repeat = 1, model, mode = 'batch', maxWaitMs = BATCH_WAIT_MS }) => {
  const { judgeRequest, readJudgeReply } = await loadJudge()
  const { runBatch } = await loadBatch()
  // models: calls per served model; refusals: declined calls per refusal category ("none" when the API gives none);
  // batches: batches sent; retried: batch requests that came back unanswered and were asked again directly.
  const stats = { calls: 0, thinking: 0, outputTokens: 0, models: {}, refusals: {}, mode, batches: 0, retried: 0 }
  const tally = (counts, key) => {
    counts[key] = (counts[key] ?? 0) + 1
  }

  /** Reads one judge reply into the stats; a refusal is counted and thrown on, never retried. */
  const record = body => {
    let read
    try {
      read = readJudgeReply(body)
    } catch (error) {
      if (error?.isRefusal) {
        stats.calls += 1
        tally(stats.models, error.model ?? 'unknown')
        tally(stats.refusals, error.category ?? 'none')
      }
      throw error
    }
    stats.calls += 1
    stats.outputTokens += read.outputTokens
    tally(stats.models, read.model ?? 'unknown')
    if (read.thinking !== '') stats.thinking += 1
    return read
  }

  const callJudge = async (original, proposal) => {
    for (let attempt = 0; ; attempt += 1) {
      let res
      try {
        res = await api.fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify(judgeRequest(original, proposal, effort, model)),
        })
      } catch (error) {
        // A dropped connection says nothing about the rewrite, so the judge asks again before giving up.
        if (attempt === 3) throw new Error(`judge call failed: ${String(error?.cause?.code ?? error?.message ?? error).slice(0, 80)}`)
        await deps.sleep(1000 * 2 ** attempt)
        continue
      }
      // A refusal is counted and thrown on, never retried: asking again asks the same thing.
      if (res.status === 200) return record(JSON.parse(res.text))
      if (![429, 500, 529].includes(res.status) || attempt === 3) throw new Error(`judge call failed: status ${res.status}`)
      await deps.sleep(1000 * 2 ** attempt)
    }
  }

  const fewAtOnce = createLock(4)
  const queue = []
  const ask =
    mode === 'batch'
      ? (original, proposal) => new Promise((resolve, reject) => queue.push({ original, proposal, resolve, reject }))
      : (original, proposal) => fewAtOnce(() => callJudge(original, proposal))

  /** Sends every queued call as one batch and settles each queued promise with its result. */
  const flush = async () => {
    const items = queue.splice(0)
    if (items.length === 0) return
    let results
    try {
      stats.batches += 1
      const requests = items.map((item, i) => ({ custom_id: `j${i}`, params: judgeRequest(item.original, item.proposal, effort, model) }))
      results = (await runBatch(api, { apiKey, requests, maxWaitMs })).results
    } catch {
      // The batch as a whole failed (it could not be created, checked or read): every call is asked directly.
      results = new Map()
    }
    await Promise.all(
      items.map(async (item, i) => {
        const result = results.get(`j${i}`)
        try {
          if (result?.type === 'succeeded') return item.resolve(record(result.message))
          stats.retried += 1
          item.resolve(await fewAtOnce(() => callJudge(item.original, item.proposal)))
        } catch (error) {
          item.reject(error)
        }
      }),
    )
  }

  const judge = async (original, proposal) => {
    const runs = await Promise.all(Array.from({ length: repeat }, () => ask(original, proposal)))
    const verdicts = runs.map(run => run.verdict)
    const verdict = verdicts.includes('worse') ? 'worse' : verdicts.every(v => v === 'better') ? 'better' : 'equal'
    return {
      verdict,
      verdicts,
      isStable: new Set(verdicts).size === 1,
      reason: (runs.find(run => run.verdict === verdict) ?? runs[0]).reason,
      thinking: runs.map(run => run.thinking),
    }
  }

  return { judge, flush, stats }
}

/**
 * One rewrite of one prompt through a set of hooks, up to the judge: gate already passed, then client,
 * parser, guard. `alone` is the lock around the rewriter call. It returns a finished sample, or one with
 * `toJudge` set, which `judgeSample` finishes. `api` and `ready` come from `createSignIn`.
 */
export const rewriteSample = async ({ hooks, apiKey, alone, api = deps, ready = async () => {} }, prompt) => {
  let result
  try {
    result = await alone(async () => {
      await ready()
      return hooks.optimize(api, { apiKey, model: 'claude-haiku-5-5' }, prompt)
    })
  } catch (error) {
    return sampleError(prompt, error, {})
  }
  return checkReply(hooks, prompt, result)
}

/**
 * The parser and guard of `hooks` applied to one rewriter result. compare.mjs uses it alone to run two
 * guards on the same reply, when the arms differ only in their checks.
 */
export const checkReply = (hooks, prompt, result) => {
  // `model` is the rewriter's served model, kept on every sample whose reply carried one.
  const model = result.model
  try {
    const served = model === undefined ? {} : { model }
    // A refusal is its own outcome: the client did not retry it, and there is nothing to score.
    if (result.kind === 'skip' && result.reason === 'refused')
      return { outcome: 'refused', refusedBy: 'rewriter', category: result.category ?? null, final: prompt, ...served }
    if (result.kind !== 'reply') return { outcome: 'failed', final: prompt, detail: `${result.kind}: ${result.reason ?? ''}`, ...served }

    const parsed = hooks.parseResponse(result.text)
    if (parsed.kind === 'invalid') return { outcome: 'reverted', final: prompt, detail: 'malformed reply', ...served }
    if (parsed.kind === 'unchanged' || parsed.text === prompt.trim()) return { outcome: 'unchanged', final: prompt, ...served }

    const verdict = hooks.acceptRewrite(prompt, parsed.text)
    if (!verdict.isOk) return { outcome: 'reverted', final: prompt, detail: verdict.reason, rejected: parsed.text, ...served }
    return { toJudge: { prompt, text: parsed.text, served } }
  } catch (error) {
    return sampleError(prompt, error, model === undefined ? {} : { model })
  }
}

const sampleError = (prompt, error, served) => ({
  outcome: 'error',
  final: prompt,
  detail: String(error?.message ?? error).slice(0, 200),
  ...served,
})

/**
 * Finishes a sample from `rewriteSample`: one that is already finished is returned as it is, one with
 * `toJudge` is judged. With a batch judge the returned promise settles only after `flush()`.
 */
export const judgeSample = async (judge, sample) => {
  if (sample.toJudge === undefined) return sample
  const { prompt, text, served } = sample.toJudge
  let judged
  try {
    judged = await judge(prompt, text)
  } catch (error) {
    // The judge declined: the rewrite stands unscored, so it counts neither as better nor as worse.
    if (error?.isRefusal) return { outcome: 'refused', refusedBy: 'judge', category: error.category, final: text, ...served }
    return sampleError(prompt, error, served)
  }
  return {
    outcome: judged.verdict,
    final: text,
    detail: judged.reason,
    verdicts: judged.verdicts,
    isStable: judged.isStable,
    thinking: judged.thinking,
    ...served,
  }
}

/** Drops everything that quotes a prompt, so a private set leaves only outcomes behind. */
export const stripText = sample => ({
  outcome: sample.outcome,
  verdicts: sample.verdicts,
  isStable: sample.isStable,
  refusedBy: sample.refusedBy,
  category: sample.category,
  model: sample.model,
})

/**
 * Refusals in a list of samples, by who declined and by category: `{ rewriter: { cyber: 2 }, judge: {} }`.
 * A category of null is counted as "none".
 */
export const countRefusals = samples => {
  const counts = { rewriter: {}, judge: {} }
  for (const s of samples) {
    if (s.outcome !== 'refused') continue
    const by = counts[s.refusedBy] ?? (counts[s.refusedBy] = {})
    const key = s.category ?? 'none'
    by[key] = (by[key] ?? 0) + 1
  }
  return counts
}

/** Served models in a list of samples: `{ 'claude-haiku-5-5': 412 }`. */
export const countModels = samples => {
  const counts = {}
  for (const s of samples) if (s.model !== undefined) counts[s.model] = (counts[s.model] ?? 0) + 1
  return counts
}

/** How the judge's calls went out, for a summary line: "2 batches, 0 asked again directly" or "direct calls". */
export const describeTransport = stats =>
  stats.mode === 'direct'
    ? 'direct calls'
    : `${stats.batches} ${stats.batches === 1 ? 'batch' : 'batches'}, ${stats.retried} asked again directly`

/** A counted map as text, such as "0" when empty or "3 (cyber 2, none 1)". */
export const describeCounts = counts => {
  const entries = Object.entries(counts)
  const total = entries.reduce((sum, [, n]) => sum + n, 0)
  return total === 0 ? '0' : `${total} (${entries.map(([key, n]) => `${key} ${n}`).join(', ')})`
}
