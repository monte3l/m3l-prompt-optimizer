// Compares two versions of the mod's hooks, usually two system prompts, on the same prompts.
//
//   ANTHROPIC_API_KEY=... node evals/compare.mjs --a <hooks folder> --b <hooks folder> [options]
//
// Each prompt is rewritten by both arms back to back, in alternating order, and every rewrite is judged by the
// same judge. The two arms therefore see the same API conditions, and the analysis is on pairs: how often only A,
// or only B, had a rewrite judged worse (or better), with an exact one-sided McNemar test, and a sign test across
// prompts as a check that one prompt does not drive the result. A per-slice table (language, restriction,
// length; see evals/slices.ts) shows each arm's better, equal and worse counts on the same decided pairs.
// The run ends with pass or fail against the adoption rule in evals/adoption.json (see evals/adoption.ts).
// When the arms differ only in their checks (same system prompt and client), each sample is one rewriter reply
// that both guards read, and a text both kept is judged once: a pair then differs only where one guard refused.
//
// Options:
//   --samples <n>        rewrites per prompt per arm (default 3)
//   --suite <name>       gate (default), diagnostic or all
//   --private-cases <f>  also run a private prompt file. Nothing that quotes those prompts is printed or saved
//   --concurrency <n>    rewriter calls in flight at once (default 3). Failed and timed-out samples are left out
//                        of the pairs, so some concurrency costs only samples, never a verdict
//   --cases <file>       compare on this public prompt file (a JSON array of prompts) instead of the default suites
//   --limit <n>          use only the first n prompts, for a smoke test
//   --out <file>         write the aggregates and the per-sample outcomes here as JSON
//   --judge <mode>       batch (default): every judgment goes out in one Message Batch once all rewrites are
//                        in, at half the price; direct: one call at a time
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import {
  countModels,
  countRefusals,
  createJudge,
  createLock,
  describeCounts,
  describeTransport,
  JUDGE_MODES,
  judgeSample,
  loadAdoption,
  loadHooks,
  loadJudge,
  loadSlices,
  loadStats,
  pool,
  checkReply,
  deps,
  rewriteSample,
  root,
  stripText,
} from './harness.mjs'

const args = process.argv.slice(2)
const valueOf = name => {
  const at = args.indexOf(name)
  return at === -1 ? undefined : args[at + 1]
}
const usage = message => {
  console.error(message)
  process.exit(2)
}
const dirA = valueOf('--a')
const dirB = valueOf('--b')
if (dirA === undefined || dirB === undefined) usage('Pass --a <hooks folder> and --b <hooks folder>.')
const samples = Number(valueOf('--samples') ?? 3)
const concurrency = Number(valueOf('--concurrency') ?? 3)
const suite = valueOf('--suite') ?? 'gate'
const privatePath = valueOf('--private-cases')
const outPath = valueOf('--out')
const casesPath = valueOf('--cases')
const limit = valueOf('--limit') === undefined ? Infinity : Number(valueOf('--limit'))
if (!Number.isInteger(samples) || samples < 1 || samples > 20) usage('--samples must be a whole number from 1 to 20.')
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) usage('--concurrency must be a whole number from 1 to 8.')
if (!['gate', 'diagnostic', 'all'].includes(suite)) usage('--suite must be gate, diagnostic or all.')
const judgeMode = valueOf('--judge') ?? 'batch'
if (!JUDGE_MODES.includes(judgeMode)) usage(`--judge must be one of: ${JUDGE_MODES.join(', ')}.`)

const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
if (apiKey === '') usage('Set ANTHROPIC_API_KEY for this run.')

const { DEFAULT_JUDGE_EFFORT, JUDGE_MODEL } = await loadJudge()
const { binomialCdf, mcnemarOneSided, upperBound } = await loadStats()
const { charCount, pairedSliceTable, tallySlices, untagged } = await loadSlices()
const arms = { a: await loadHooks(resolve(dirA)), b: await loadHooks(resolve(dirB)) }
const sameFile = file => readFileSync(join(resolve(dirA), file), 'utf8') === readFileSync(join(resolve(dirB), file), 'utf8')
const HOOK_FILES = ['gate.ts', 'client.ts', 'guard.ts', 'system-prompt.ts']
if (HOOK_FILES.every(sameFile))
  usage('Both hooks folders hold the same gate, client, guard and system prompt, so there is nothing to compare.')
// When only the checks differ (same system prompt and client), both arms read the same rewriter reply, so a
// pair differs only where one guard refused what the other kept: the comparison measures the guard alone.
const isGuardOnly = arms.a.SYSTEM_PROMPT === arms.b.SYSTEM_PROMPT && sameFile('client.ts')

const read = file => JSON.parse(readFileSync(file, 'utf8'))

// The adoption rule is read before any call, so a broken rule costs nothing.
const { assessAdoption, parseRule } = await loadAdoption()
const rule = (() => {
  try {
    return parseRule(read(join(root, 'evals/adoption.json')))
  } catch (error) {
    return usage(`evals/adoption.json: ${error.message}`)
  }
})()

/** A private file is read with a fixed error message: a JSON parser quotes the text it chokes on. */
const readPrivate = file => {
  try {
    return read(file)
  } catch {
    return usage('The --private-cases file could not be read as a JSON array of prompts.')
  }
}
const prompts =
  casesPath !== undefined
    ? read(casesPath)
        .map(c => ({ ...c, suite: 'gate' }))
        .filter(
          c =>
            arms.a.shouldRewrite({ text: c.prompt, origin: { kind: 'composer' } }, { enabled: true, hasKey: true, isLatched: false }).isGo,
        )
        .slice(0, limit)
    : [
        ...(suite === 'gate' ? [] : read(join(root, 'evals/cases.json')).map(c => ({ ...c, suite: 'diagnostic' }))),
        ...(suite === 'diagnostic' ? [] : read(join(root, 'evals/realistic.json')).map(c => ({ ...c, suite: 'gate' }))),
        ...(suite === 'diagnostic' || privatePath === undefined
          ? []
          : readPrivate(privatePath).map(c => ({ ...c, suite: 'gate', private: true }))),
      ]
        .filter(
          c =>
            arms.a.shouldRewrite(
              { text: c.prompt, origin: c.origin ?? { kind: 'composer' } },
              { enabled: true, hasKey: true, isLatched: false },
            ).isGo,
        )
        .slice(0, limit)

// Public prompts carry their language and restriction tags, so every slice of the report is complete.
const missingTags = untagged(prompts.filter(c => !c.private))
if (missingTags.length > 0)
  usage(`These prompts need a "lang" (en or other) and a "restriction" (true or false) tag: ${missingTags.join(', ')}`)

const { judge, flush, stats } = await createJudge({ apiKey, effort: DEFAULT_JUDGE_EFFORT, repeat: 1, mode: judgeMode })
const alone = createLock(concurrency)

// ---- run: every prompt, `samples` times, both arms back to back --------------------
// Every rewrite first, then one flush for every judgment: a batch judge sends them all as one batch.
const rewritten = await pool(
  prompts,
  async c => {
    const taken = []
    for (let i = 0; i < samples; i += 1) {
      const order = i % 2 === 0 ? ['a', 'b'] : ['b', 'a']
      const pair = {}
      if (isGuardOnly) {
        let result
        try {
          result = await alone(() => arms.a.optimize(deps, { apiKey, model: 'claude-haiku-5-5' }, c.prompt))
        } catch (error) {
          result = { kind: 'skip', reason: String(error?.message ?? error).slice(0, 80) }
        }
        for (const arm of order) pair[arm] = checkReply(arms[arm], c.prompt, result)
      } else for (const arm of order) pair[arm] = await rewriteSample({ hooks: arms[arm], apiKey, alone }, c.prompt)
      taken.push(pair)
    }
    return { c, taken }
  },
  6,
)
const pending = rewritten.map(async ({ c, taken }) => {
  const keep = s => (c.private ? stripText(s) : s)
  const pairs = await Promise.all(
    taken.map(async p => {
      // Two arms that kept the same text share one judgment, as they share the reply in a guard-only run.
      const isShared = isGuardOnly && p.a.toJudge !== undefined && p.a.toJudge.text === p.b.toJudge?.text
      const a = judgeSample(judge, p.a)
      const b = isShared ? a : judgeSample(judge, p.b)
      return { a: keep(await a), b: keep(await b) }
    }),
  )
  return {
    id: c.id,
    suite: c.suite,
    private: c.private === true,
    prompt: c.private ? undefined : c.prompt,
    lang: c.lang,
    restriction: c.restriction,
    chars: charCount(c.prompt),
    pairs,
  }
})
await flush()
const rows = await Promise.all(pending)

// ---- analysis ----------------------------------------------------------------------
// Outcomes that leave a pair undecided: a failed call, an error, and a refusal by the rewriter or the judge,
// which scored nothing.
const FAILED = new Set(['failed', 'error', 'refused'])
const allPairs = rows.flatMap(r => r.pairs.map(p => ({ id: r.id, ...p })))
const decided = allPairs.filter(p => !FAILED.has(p.a.outcome) && !FAILED.has(p.b.outcome))
const outcomes = ['better', 'equal', 'unchanged', 'worse', 'reverted', 'refused', 'failed', 'error']
const armSamples = arm => allPairs.map(p => p[arm])
const refusals = { a: countRefusals(armSamples('a')), b: countRefusals(armSamples('b')) }
const armCounts = arm => Object.fromEntries(outcomes.map(o => [o, allPairs.filter(p => p[arm].outcome === o).length]))
const pct = x => `${(x * 100).toFixed(1)}%`

const event = name => {
  const onlyA = decided.filter(p => p.a.outcome === name && p.b.outcome !== name).length
  const onlyB = decided.filter(p => p.b.outcome === name && p.a.outcome !== name).length
  return { onlyA, onlyB, pBFewer: mcnemarOneSided(onlyA, onlyB), pBMore: mcnemarOneSided(onlyB, onlyA) }
}
const worse = event('worse')
const better = event('better')

/** Per prompt: how many of its decided pairs had the event in each arm; prompts that tie say nothing. */
const signTest = name => {
  let bFewer = 0
  let bMore = 0
  for (const r of rows) {
    const ps = r.pairs.filter(p => !FAILED.has(p.a.outcome) && !FAILED.has(p.b.outcome))
    const a = ps.filter(p => p.a.outcome === name).length
    const b = ps.filter(p => p.b.outcome === name).length
    if (b < a) bFewer += 1
    else if (b > a) bMore += 1
  }
  const n = bFewer + bMore
  return { bFewer, bMore, pBFewer: n === 0 ? 1 : binomialCdf(bMore, n, 0.5), pBMore: n === 0 ? 1 : binomialCdf(bFewer, n, 0.5) }
}
const worseByPrompt = signTest('worse')
const betterByPrompt = signTest('better')

const rate = (arm, name) => {
  const d = decided.length
  const k = decided.filter(p => p[arm].outcome === name).length
  return { k, n: d, share: d === 0 ? 0 : k / d, upper: upperBound(k, d) }
}
/** Per slice, over the pairs where both arms were decided, so the two arms count the same prompts. */
const decidedByRow = rows.flatMap(r => r.pairs.filter(p => !FAILED.has(p.a.outcome) && !FAILED.has(p.b.outcome)).map(p => ({ r, p })))
const sliceRows = arm => tallySlices(decidedByRow.map(({ r, p }) => ({ c: r, outcome: p[arm].outcome })))
const slices = { a: sliceRows('a'), b: sliceRows('b') }
const adoption = assessAdoption(rule, { worse, better, slices })

const p4 = x => x.toFixed(4)
const lines = [
  `Compared on ${prompts.length} prompts, ${samples} samples each, ${allPairs.length} pairs (${decided.length} with both arms decided), judge ${JUDGE_MODEL}${isGuardOnly ? '; guard only: both arms read the same rewriter reply' : ''}.`,
  `Arm A: ${dirA}`,
  `Arm B: ${dirB}`,
  ``,
  `| outcome | arm A | arm B |`,
  `| --- | --- | --- |`,
  ...outcomes.map(o => `| ${o} | ${armCounts('a')[o]} | ${armCounts('b')[o]} |`),
  ``,
  `Worse, over decided pairs: A ${rate('a', 'worse').k} of ${rate('a', 'worse').n} (${pct(rate('a', 'worse').share)}, upper limit ${pct(rate('a', 'worse').upper)}); B ${rate('b', 'worse').k} of ${rate('b', 'worse').n} (${pct(rate('b', 'worse').share)}, upper limit ${pct(rate('b', 'worse').upper)}).`,
  `  paired: only A worse ${worse.onlyA}, only B worse ${worse.onlyB}; one-sided p that B has fewer worse ${p4(worse.pBFewer)}, that B has more ${p4(worse.pBMore)}.`,
  `  across prompts: B fewer worse on ${worseByPrompt.bFewer}, more on ${worseByPrompt.bMore}; p fewer ${p4(worseByPrompt.pBFewer)}, p more ${p4(worseByPrompt.pBMore)}.`,
  `Better, over decided pairs: A ${rate('a', 'better').k} (${pct(rate('a', 'better').share)}); B ${rate('b', 'better').k} (${pct(rate('b', 'better').share)}).`,
  `  paired: only A better ${better.onlyA}, only B better ${better.onlyB}; one-sided p that B has fewer better ${p4(better.pBFewer)}, that B has more ${p4(better.pBMore)}.`,
  `  across prompts: B fewer better on ${betterByPrompt.bFewer}, more on ${betterByPrompt.bMore}; p fewer ${p4(betterByPrompt.pBFewer)}, p more ${p4(betterByPrompt.pBMore)}.`,
  ``,
  `Per slice (decided pairs; unchanged and reverted are counted in the share but not shown):`,
  ``,
  ...pairedSliceTable(slices.a, slices.b),
  ``,
  `Judge: ${stats.calls} calls, thinking in ${stats.thinking}, declined ${describeCounts(stats.refusals)}; ${describeTransport(stats)}.`,
  `Refused samples: A rewriter ${describeCounts(refusals.a.rewriter)}, judge ${describeCounts(refusals.a.judge)}; B rewriter ${describeCounts(refusals.b.rewriter)}, judge ${describeCounts(refusals.b.judge)}.`,
  `Served models: rewriter A ${describeCounts(countModels(armSamples('a')))}, B ${describeCounts(countModels(armSamples('b')))}; judge ${describeCounts(stats.models)}.`,
  ``,
  `Adoption rule (evals/adoption.json), A is the baseline:`,
  ``,
  `| check | met | detail |`,
  `| --- | --- | --- |`,
  ...adoption.checks.map(c => `| ${c.name} | ${c.isMet ? 'yes' : '**no**'} | ${c.detail} |`),
  ``,
  `Adoption: ${adoption.isAdopted ? 'pass' : 'fail'}${adoption.isAdopted ? '. B must still meet the release bars of evals/run.mjs.' : ''}`,
]
console.log(lines.join('\n'))

if (outPath !== undefined) {
  writeFileSync(
    outPath,
    JSON.stringify(
      {
        dirA,
        dirB,
        samples,
        suite,
        judge: JUDGE_MODEL,
        armCounts: { a: armCounts('a'), b: armCounts('b') },
        worse,
        better,
        worseByPrompt,
        betterByPrompt,
        slices,
        refusals,
        judgeStats: stats,
        adoption: { rule, ...adoption },
        rows,
      },
      null,
      1,
    ),
  )
}
