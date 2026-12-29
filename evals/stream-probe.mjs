// Measures when the first token of a rewrite arrives, against when the whole reply does, on the mod's real request
// sent with streaming on. It asks one question: would a deadline on the first token, with one quick retry, rescue
// the calls that miss the mod's 6.5-second deadline?
//
//   ANTHROPIC_API_KEY=... node evals/stream-probe.mjs [--calls <n>] [--first <seconds>] [--out <file>]
//
// The mod does not stream: its `$.http.fetch` call resolves only once the whole body is read. Claude Code 2.1.333 added
// `$.http.stream`, but this probe's result shows no gain from it (UNVERIFIED.md item 25). It runs outside the mod, in
// Node. Every prompt of both suites that passes the gate is sent in turn,
// cycling until `--calls` calls are made, one at a time, with no deadline and a 70-second hard stop. The report gives
// p50, p90 and p99 of the time to the response headers, to the first text token and to the end, per length slice,
// and counts the calls past 6.5 seconds by whether their first token was late. Only counts and timings are printed;
// no prompt or reply text.
//
// Options:
//   --calls <n>      calls to make (1 to 1000, default 500)
//   --first <s>      the first-token deadline to test (0.5 to 6, default 2)
//   --out <file>     write every call's timings as JSON
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { installResolver, loadHooks, loadSlices, root } from './harness.mjs'

const args = process.argv.slice(2)
const valueOf = name => (args.indexOf(name) === -1 ? undefined : args[args.indexOf(name) + 1])
const usage = message => {
  console.error(message)
  process.exit(2)
}
const calls = Number(valueOf('--calls') ?? 500)
const first = Number(valueOf('--first') ?? 2)
const outPath = valueOf('--out')
if (!Number.isInteger(calls) || calls < 1 || calls > 1000) usage('--calls must be a whole number from 1 to 1000.')
if (!Number.isFinite(first) || first < 0.5 || first > 6) usage('--first must be a number of seconds from 0.5 to 6.')
const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
if (apiKey === '') usage('Set ANTHROPIC_API_KEY for this run.')

installResolver()
const hooks = await loadHooks(join(root, 'hooks'))
const { buildRequest } = await import(pathToFileURL(join(root, 'hooks/client.ts')).href)
const { charCount, lengthBucket } = await loadSlices()
const model = 'claude-haiku-5-5'
/** The mod's total deadline per call (hooks/client.ts), and the hard stop for a hung call here. */
const DEADLINE_MS = 6500
const HARD_STOP_MS = 70_000

const read = file => JSON.parse(readFileSync(join(root, file), 'utf8'))
const prompts = [...read('evals/realistic.json'), ...read('evals/cases.json')].filter(
  c =>
    hooks.shouldRewrite({ text: c.prompt, origin: c.origin ?? { kind: 'composer' } }, { enabled: true, hasKey: true, isLatched: false })
      .isGo,
)

/** Reads a server-sent event stream and notes when the first text token and the end arrived. */
const readStream = async (body, started, mark) => {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true })
    for (let at = buffer.indexOf('\n\n'); at !== -1; at = buffer.indexOf('\n\n')) {
      const event = buffer.slice(0, at)
      buffer = buffer.slice(at + 2)
      const data = event
        .split('\n')
        .filter(line => line.startsWith('data:'))
        .map(line => line.slice(5).trim())
        .join('')
      if (data === '') continue
      let value
      try {
        value = JSON.parse(data)
      } catch {
        continue
      }
      if (value.type === 'message_start') mark.model = value.message?.model
      if (value.type === 'content_block_delta' && value.delta?.type === 'text_delta' && mark.firstMs === undefined)
        mark.firstMs = Math.round(performance.now() - started)
      if (value.type === 'message_delta') {
        mark.stop = value.delta?.stop_reason
        mark.output = value.usage?.output_tokens
      }
      if (value.type === 'error') mark.error = value.error?.type
    }
  }
}

const call = async c => {
  const { url, init } = buildRequest({ apiKey, model }, c.prompt)
  const body = { ...JSON.parse(init.body), stream: true }
  const controller = new AbortController()
  const stop = setTimeout(() => controller.abort(), HARD_STOP_MS)
  const started = performance.now()
  const mark = { id: c.id, length: lengthBucket(charCount(c.prompt)) }
  try {
    const res = await fetch(url, { ...init, body: JSON.stringify(body), signal: controller.signal })
    mark.status = res.status
    mark.headersMs = Math.round(performance.now() - started)
    if (res.status === 200) await readStream(res.body, started, mark)
    else await res.text()
    mark.totalMs = Math.round(performance.now() - started)
  } catch (error) {
    mark.totalMs = Math.round(performance.now() - started)
    mark.error = controller.signal.aborted ? 'hung' : String(error?.cause?.code ?? error?.name ?? 'network')
  } finally {
    clearTimeout(stop)
  }
  return mark
}

const results = []
for (let i = 0; i < calls; i += 1) results.push(await call(prompts[i % prompts.length]))

// ---- report ------------------------------------------------------------------------
const percentile = (values, p) => {
  if (values.length === 0) return '-'
  const sorted = [...values].sort((x, y) => x - y)
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]
}
const triple = values => `${percentile(values, 50)} / ${percentile(values, 90)} / ${percentile(values, 99)}`
const rowFor = (label, list) => {
  const ok = list.filter(r => r.status === 200 && r.error === undefined)
  return `| ${label} | ${list.length} | ${ok.length} | ${triple(ok.map(r => r.headersMs))} | ${triple(ok.filter(r => r.firstMs !== undefined).map(r => r.firstMs))} | ${triple(ok.map(r => r.totalMs))} |`
}
const firstLimit = first * 1000
const late = results.filter(r => r.totalMs > DEADLINE_MS)
const lateFirst = late.filter(r => r.firstMs === undefined || r.firstMs > firstLimit)
const served = {}
for (const r of results) if (r.model !== undefined) served[r.model] = (served[r.model] ?? 0) + 1

console.log(`Streamed ${results.length} calls over ${prompts.length} gate-passing prompts, one at a time, model ${model}.`)
console.log(
  `Served by: ${
    Object.entries(served)
      .map(([m, n]) => `${m} ${n}`)
      .join(', ') || 'none'
  }.`,
)
console.log(
  `Errors: ${results.filter(r => r.error !== undefined || r.status !== 200).length} (hung ${results.filter(r => r.error === 'hung').length}).`,
)
console.log('')
console.log('Milliseconds, p50 / p90 / p99, on calls that completed:')
console.log('')
console.log('| length | calls | completed | headers | first token | whole reply |')
console.log('| --- | --- | --- | --- | --- | --- |')
console.log(rowFor('all', results))
for (const bucket of ['under 80', '80 to 300', 'over 300'])
  console.log(
    rowFor(
      bucket,
      results.filter(r => r.length === bucket),
    ),
  )
console.log('')
console.log(
  `Past the ${DEADLINE_MS / 1000}-second deadline: ${late.length} of ${results.length}. Of those, first token later than ${first} s (or never): ${lateFirst.length}; first token in time but a slow reply: ${late.length - lateFirst.length}.`,
)
console.log(
  `Calls whose first token came after ${first} s: ${results.filter(r => r.firstMs === undefined || r.firstMs > firstLimit).length} of ${results.length}.`,
)
if (outPath !== undefined) writeFileSync(outPath, JSON.stringify({ model, calls: results.length, first, results }, null, 2))
