import { SYSTEM_PROMPT } from './system-prompt.js'

export const API_URL = 'https://api.anthropic.com/v1/messages'
export const TOTAL_MS = 6500
export const MIN_RETRY_MS = 2500
export const MAX_RETRY_AFTER_MS = 2000
export const MAX_TOKENS = 2048
/** A call that fails this close to the deadline was cut off by it: the host's timer can fire a moment early. */
export const DEADLINE_SLACK_MS = 50

export type HttpReply = { status: number; headers: Record<string, string>; text: string }
export type HttpInit = {
  method?: string
  headers?: Record<string, string>
  body?: string
  /** Claude Code 2.1.333 and newer cancel the request after this long; older versions ignore it. */
  timeoutMs?: number
}

/** What the client needs from the host; the handler adapts `$` to it. */
export type Deps = {
  fetch: (url: string, init: HttpInit) => Promise<HttpReply>
  /** Resolves after `ms`; used to back off before a retry. */
  sleep: (ms: number) => Promise<void>
  /** Resolves after `ms` unless `signal` aborts first; raced against the fetch. */
  timeout: (ms: number, signal: AbortSignal) => Promise<void>
  now: () => Promise<number>
}

export type ClientConfig = { apiKey: string; model: string }

/**
 * What a 200 reply says about itself beyond its text: the model that served it and, on a refusal, the
 * refusal category (`stop_details.category`, null when the API gives none). Neither quotes the prompt.
 * The mod logs only the reason; the evals count refusals and served models from these fields.
 */
export type Served = { model?: string; category?: string | null }

export type Outcome =
  | ({ kind: 'ok'; reply: string; requestId: string } & Served)
  | { kind: 'retry'; afterMs: number; requestId: string }
  | { kind: 'latch'; reason: string; requestId: string }
  | ({ kind: 'skip'; reason: string; requestId: string } & Served)

export type Result =
  | ({ kind: 'reply'; text: string; requestId: string } & Served)
  | { kind: 'latch'; reason: string; requestId: string }
  | ({ kind: 'skip'; reason: string; requestId: string } & Served)

/**
 * Builds the Messages API call: no sampling parameters, low effort, thinking off where the model accepts it
 * (Haiku only), and a cache breakpoint on the system prompt.
 */
export const buildRequest = (config: ClientConfig, text: string): { url: string; init: HttpInit } => ({
  url: API_URL,
  init: {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: MAX_TOKENS,
      ...(config.model.startsWith('claude-haiku') ? { thinking: { type: 'disabled' } } : {}),
      output_config: { effort: 'low' },
      // The system prompt is the same on every call, so it carries a cache breakpoint: a call within the
      // cache lifetime of the last one reads it from the cache instead of processing it again.
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: `<prompt>${text}</prompt>` }],
    }),
  },
})

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined

/** The refusal category of a reply, or null when the API gives none. */
const refusalCategory = (body: unknown): string | null => {
  const category = field(field(body, 'stop_details'), 'category')
  return typeof category === 'string' ? category : null
}

const SPEND_MESSAGE = 'usage limits'
const CREDIT_MESSAGE = 'credit balance is too low'

/** Sorts one HTTP reply into: use it, retry it, stop for the session, or pass the prompt through. */
export const classify = (res: HttpReply): Outcome => {
  const requestId = res.headers['request-id'] ?? 'unknown'
  const body = parse(res.text)

  if (res.status === 200) {
    const model = field(body, 'model')
    const by = typeof model === 'string' ? { model } : {}
    // A refusal is its own outcome: a retry would ask the same thing again, so the prompt goes out as typed.
    if (field(body, 'stop_reason') === 'refusal')
      return { kind: 'skip', reason: 'refused', requestId, ...by, category: refusalCategory(body) }
    if (field(body, 'stop_reason') !== 'end_turn') return { kind: 'skip', reason: 'unfinished reply', requestId, ...by }
    const blocks = field(body, 'content')
    const block = Array.isArray(blocks) ? blocks.find(b => field(b, 'type') === 'text') : undefined
    const reply = field(block, 'text')
    return typeof reply === 'string' && reply !== ''
      ? { kind: 'ok', reply, requestId, ...by }
      : { kind: 'skip', reason: 'no text in reply', requestId, ...by }
  }

  const err = field(body, 'error')
  const message = String(field(err, 'message') ?? '')
  const code = field(field(err, 'details'), 'error_code')

  if ([401, 402, 403].includes(res.status)) return { kind: 'latch', reason: `key rejected (${res.status})`, requestId }
  if (code === 'enforced_spend_limit_reached') return { kind: 'latch', reason: 'spend limit reached', requestId }
  if (message.toLowerCase().includes(CREDIT_MESSAGE)) return { kind: 'latch', reason: 'credit balance is empty', requestId }
  if (res.status === 400 && message.includes(SPEND_MESSAGE)) return { kind: 'latch', reason: 'spend limit reached', requestId }

  if (res.status === 429) {
    const seconds = Number(res.headers['retry-after'] ?? '1')
    const afterMs = Number.isFinite(seconds) ? Math.max(0, seconds) * 1000 : 1000
    return afterMs <= MAX_RETRY_AFTER_MS ? { kind: 'retry', afterMs, requestId } : { kind: 'skip', reason: 'rate limited', requestId }
  }
  if ([500, 504, 529].includes(res.status)) return { kind: 'retry', afterMs: 500, requestId }

  return { kind: 'skip', reason: `status ${res.status}`, requestId }
}

/** The served model and refusal category of an outcome, only where present. */
const served = (o: Served): Served => ({
  ...(o.model === undefined ? {} : { model: o.model }),
  ...(o.category === undefined ? {} : { category: o.category }),
})

const TIMED_OUT = Symbol('timed out')

/**
 * One call with `ms` left. The host cancels it then, and the race ends the wait on a host too old to cancel. A
 * rejection is a retryable miss, unless it comes at the deadline: that is the host's own cancellation, so a timeout.
 */
const attempt = async (deps: Deps, config: ClientConfig, text: string, ms: number): Promise<Outcome | typeof TIMED_OUT> => {
  const { url, init } = buildRequest(config, text)
  const stop = new AbortController()
  const started = await deps.now()
  try {
    const won = await Promise.race([
      deps.fetch(url, { ...init, timeoutMs: ms }),
      deps.timeout(ms, stop.signal).then((): typeof TIMED_OUT => TIMED_OUT),
    ])
    return won === TIMED_OUT ? TIMED_OUT : classify(won)
  } catch {
    if ((await deps.now()) - started >= ms - DEADLINE_SLACK_MS) return TIMED_OUT
    return { kind: 'retry', afterMs: 500, requestId: 'none' }
  } finally {
    stop.abort()
  }
}

/** Asks the model to refine `text`: one try, plus one retry when the clock allows. */
export const optimize = async (deps: Deps, config: ClientConfig, text: string): Promise<Result> => {
  const started = await deps.now()
  let last: Outcome | typeof TIMED_OUT = TIMED_OUT

  for (let tries = 0; tries < 2; tries += 1) {
    const left = TOTAL_MS - ((await deps.now()) - started)
    if (left < (tries === 0 ? 1 : MIN_RETRY_MS)) break

    last = await attempt(deps, config, text, left)
    if (last === TIMED_OUT) return { kind: 'skip', reason: 'timeout', requestId: 'none' }
    if (last.kind === 'ok') return { kind: 'reply', text: last.reply, requestId: last.requestId, ...served(last) }
    if (last.kind === 'latch') return { kind: 'latch', reason: last.reason, requestId: last.requestId }
    if (last.kind === 'skip') return { kind: 'skip', reason: last.reason, requestId: last.requestId, ...served(last) }

    if (tries === 0) await deps.sleep(last.afterMs)
  }

  return last === TIMED_OUT
    ? { kind: 'skip', reason: 'timeout', requestId: 'none' }
    : { kind: 'skip', reason: 'gave up after retry', requestId: last.requestId }
}
