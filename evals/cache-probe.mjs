// Measures the system prompt's cache breakpoint on the mod's real request: does a call read the prompt from
// the cache, and how much faster is it.
//
//   ANTHROPIC_API_KEY=... node evals/cache-probe.mjs [--calls <n>] [--gap <seconds>] [--out <file>]
//
// Each gate-suite prompt that passes the gate is sent twice, back to back in alternating order: once as the mod
// sends it (the system prompt carries `cache_control`), once with the same system prompt as a plain string, which
// is never cached. Calls run one at a time, with no deadline, so the latency is the API's and not the mod's
// 6.5-second cut-off. The report gives, per arm, how many calls wrote or read the cache and the latency
// percentiles. Only counts and timings are printed; no prompt or reply text.
//
// Options:
//   --calls <n>    prompts to send, each to both arms (1 to 200, default 40)
//   --gap <s>      seconds to wait between prompts, to see whether the cache outlives a typing pause (default 0)
//   --out <file>   write every call's usage and latency as JSON
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { deps, installResolver, loadHooks, root } from './harness.mjs'

const args = process.argv.slice(2)
const valueOf = name => (args.indexOf(name) === -1 ? undefined : args[args.indexOf(name) + 1])
const usage = message => {
  console.error(message)
  process.exit(2)
}
const calls = Number(valueOf('--calls') ?? 40)
const gap = Number(valueOf('--gap') ?? 0)
const outPath = valueOf('--out')
if (!Number.isInteger(calls) || calls < 1 || calls > 200) usage('--calls must be a whole number from 1 to 200.')
if (!Number.isFinite(gap) || gap < 0 || gap > 600) usage('--gap must be a number of seconds from 0 to 600.')
const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
if (apiKey === '') usage('Set ANTHROPIC_API_KEY for this run.')

installResolver()
const hooks = await loadHooks(join(root, 'hooks'))
const { buildRequest } = await import(pathToFileURL(join(root, 'hooks/client.ts')).href)
const model = 'claude-haiku-5-5'

const prompts = JSON.parse(readFileSync(join(root, 'evals/realistic.json'), 'utf8'))
  .filter(
    c => hooks.shouldRewrite({ text: c.prompt, origin: { kind: 'composer' } }, { enabled: true, hasKey: true, isLatched: false }).isGo,
  )
  .slice(0, calls)

/** The mod's request, or the same request with the system prompt as a plain string (no breakpoint). */
const requestFor = (arm, text) => {
  const { url, init } = buildRequest({ apiKey, model }, text)
  if (arm === 'cached') return { url, init }
  const body = JSON.parse(init.body)
  body.system = hooks.SYSTEM_PROMPT
  return { url, init: { ...init, body: JSON.stringify(body) } }
}

const call = async (arm, text) => {
  const { url, init } = requestFor(arm, text)
  const started = performance.now()
  const res = await deps.fetch(url, init)
  const ms = performance.now() - started
  let body
  try {
    body = JSON.parse(res.text)
  } catch {
    body = undefined
  }
  const u = body?.usage ?? {}
  return {
    arm,
    status: res.status,
    ms: Math.round(ms),
    model: body?.model,
    stop: body?.stop_reason,
    input: u.input_tokens ?? 0,
    write: u.cache_creation_input_tokens ?? 0,
    read: u.cache_read_input_tokens ?? 0,
    output: u.output_tokens ?? 0,
  }
}

const results = []
for (let i = 0; i < prompts.length; i += 1) {
  const order = i % 2 === 0 ? ['cached', 'plain'] : ['plain', 'cached']
  for (const arm of order) results.push(await call(arm, prompts[i].prompt))
  if (gap > 0 && i < prompts.length - 1) await deps.sleep(gap * 1000)
}

const quantile = (values, q) => {
  if (values.length === 0) return NaN
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)]
}
const summary = arm => {
  const ok = results.filter(r => r.arm === arm && r.status === 200)
  const hits = ok.filter(r => r.read > 0)
  const ms = list => list.map(r => r.ms)
  return {
    arm,
    calls: results.filter(r => r.arm === arm).length,
    ok: ok.length,
    writes: ok.filter(r => r.write > 0).length,
    hits: hits.length,
    p50: quantile(ms(ok), 0.5),
    p90: quantile(ms(ok), 0.9),
    p99: quantile(ms(ok), 0.99),
    hitP50: quantile(ms(hits), 0.5),
    meanRead: hits.length === 0 ? 0 : Math.round(hits.reduce((s, r) => s + r.read, 0) / hits.length),
    meanInput: ok.length === 0 ? 0 : Math.round(ok.reduce((s, r) => s + r.input, 0) / ok.length),
  }
}
const rows = ['cached', 'plain'].map(summary)
const models = [...new Set(results.map(r => r.model).filter(Boolean))].join(', ') || 'unknown'
console.log(`Cache probe: ${prompts.length} prompts, each sent to both arms, ${gap} s between prompts, served by ${models}.`)
console.log('')
console.log(
  '| arm | calls | ok | cache writes | cache hits | mean tokens read on a hit | mean uncached input | p50 ms | p90 ms | p99 ms | p50 ms on a hit |',
)
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for (const r of rows)
  console.log(
    `| ${r.arm} | ${r.calls} | ${r.ok} | ${r.writes} | ${r.hits} | ${r.meanRead} | ${r.meanInput} | ${r.p50} | ${r.p90} | ${r.p99} | ${Number.isNaN(r.hitP50) ? 'n/a' : r.hitP50} |`,
  )
const failed = results.filter(r => r.status !== 200)
if (failed.length > 0) console.log(`\n${failed.length} calls did not return 200: ${[...new Set(failed.map(r => r.status))].join(', ')}`)
if (outPath !== undefined) writeFileSync(outPath, JSON.stringify({ calls, gap, rows, results }, null, 1))
