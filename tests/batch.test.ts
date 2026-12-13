import { describe, expect, test } from 'claude-code/testing'

import { BATCHES_URL, type BatchDeps, pollDelay, readResults, runBatch } from '../evals/batch.js'

type Reply = { status: number; text: string }
type Seen = { method: string; url: string; body?: string }

/** A fake API: answers each call from `script` in order and records what was sent. */
const fake = (script: Array<Reply | Error>) => {
  const seen: Seen[] = []
  const slept: number[] = []
  const clock = { t: 0 }
  const deps: BatchDeps = {
    fetch: async (url, init) => {
      seen.push({ method: init.method, url, ...(init.body === undefined ? {} : { body: init.body }) })
      const next = script.shift()
      if (next === undefined) throw new Error('unexpected call')
      if (next instanceof Error) throw next
      return next
    },
    sleep: async ms => {
      slept.push(ms)
      clock.t += ms
    },
    now: async () => clock.t,
  }
  return { deps, seen, slept }
}

const ok = (value: unknown): Reply => ({ status: 200, text: typeof value === 'string' ? value : JSON.stringify(value) })
const line = (id: string, result: unknown) => JSON.stringify({ custom_id: id, result })
const message = { model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [] }
const requests = [
  { custom_id: 'j0', params: { model: 'm' } },
  { custom_id: 'j1', params: { model: 'm' } },
]

describe('readResults', () => {
  test('reads each line by custom_id, with the error type of an errored request', () => {
    const text = [
      line('j0', { type: 'succeeded', message }),
      line('j1', { type: 'errored', error: { type: 'error', error: { type: 'overloaded_error', message: 'x' } } }),
      line('j2', { type: 'expired' }),
      line('j3', { type: 'canceled' }),
      '',
    ].join('\n')
    const results = readResults(text)
    expect(results.get('j0')).toEqual({ type: 'succeeded', message })
    expect(results.get('j1')).toEqual({ type: 'errored', detail: 'overloaded_error' })
    expect(results.get('j2')).toEqual({ type: 'expired', detail: 'expired' })
    expect(results.get('j3')).toEqual({ type: 'canceled', detail: 'canceled' })
  })

  test('leaves out a line that does not parse or has no custom_id', () => {
    const results = readResults(['{not json', JSON.stringify({ result: { type: 'succeeded' } }), line('j0', { type: 'other' })].join('\n'))
    expect(results.size).toBe(0)
  })
})

describe('pollDelay', () => {
  test('starts at 5 seconds and doubles to a one-minute ceiling', () => {
    expect([0, 1, 2, 3, 4, 5].map(pollDelay)).toEqual([5000, 10000, 20000, 40000, 60000, 60000])
  })
})

describe('runBatch', () => {
  test('creates the batch with every request, polls until it ends, then reads the results', async () => {
    const { deps, seen, slept } = fake([
      ok({ id: 'msgbatch_1', processing_status: 'in_progress' }),
      ok({ id: 'msgbatch_1', processing_status: 'in_progress' }),
      ok({ id: 'msgbatch_1', processing_status: 'ended', results_url: 'https://results/1' }),
      ok(`${line('j0', { type: 'succeeded', message })}\n${line('j1', { type: 'succeeded', message })}\n`),
    ])
    const run = await runBatch(deps, { apiKey: 'k', requests, maxWaitMs: 60_000 })
    expect(run.id).toBe('msgbatch_1')
    expect(run.isCanceled).toBe(false)
    expect(run.results.get('j1')).toEqual({ type: 'succeeded', message })
    expect(seen.map(s => `${s.method} ${s.url}`)).toEqual([
      `POST ${BATCHES_URL}`,
      `GET ${BATCHES_URL}/msgbatch_1`,
      `GET ${BATCHES_URL}/msgbatch_1`,
      'GET https://results/1',
    ])
    expect(JSON.parse(seen[0]?.body ?? '')).toEqual({ requests })
    expect(slept).toEqual([5000, 10000])
  })

  test('cancels a batch that runs past the wait, and still reads what it finished', async () => {
    const { deps, seen } = fake([
      ok({ id: 'b', processing_status: 'in_progress' }),
      ok({ id: 'b', processing_status: 'in_progress' }),
      ok({ id: 'b', processing_status: 'canceling' }),
      ok({ id: 'b', processing_status: 'canceling' }),
      ok({ id: 'b', processing_status: 'ended', results_url: 'https://results/b' }),
      ok(`${line('j0', { type: 'succeeded', message })}\n${line('j1', { type: 'canceled' })}`),
    ])
    const run = await runBatch(deps, { apiKey: 'k', requests, maxWaitMs: 12_000 })
    expect(run.isCanceled).toBe(true)
    expect(seen.filter(s => s.url.endsWith('/cancel')).length).toBe(1)
    expect(run.results.get('j0')?.type).toBe('succeeded')
    expect(run.results.get('j1')).toEqual({ type: 'canceled', detail: 'canceled' })
  })

  test('marks a request with no result line as missing', async () => {
    const { deps } = fake([
      ok({ id: 'b', processing_status: 'ended', results_url: 'https://results/b' }),
      ok(line('j0', { type: 'succeeded', message })),
    ])
    const run = await runBatch(deps, { apiKey: 'k', requests, maxWaitMs: 1000 })
    expect(run.results.get('j1')).toEqual({ type: 'missing', detail: 'no result line' })
  })

  test('retries the create call on overload and a dropped connection', async () => {
    const { deps, seen } = fake([
      { status: 529, text: '' },
      new Error('socket hang up'),
      ok({ id: 'b', processing_status: 'ended', results_url: 'https://results/b' }),
      ok(''),
    ])
    const run = await runBatch(deps, { apiKey: 'k', requests, maxWaitMs: 1000 })
    expect(seen.filter(s => s.method === 'POST').length).toBe(3)
    expect(run.results.get('j0')?.type).toBe('missing')
  })

  test('gives up with the status on a rejected request, without retrying', async () => {
    const { deps, seen } = fake([{ status: 400, text: '{}' }])
    let message = ''
    try {
      await runBatch(deps, { apiKey: 'k', requests, maxWaitMs: 1000 })
    } catch (error) {
      message = String((error as Error).message)
    }
    expect(message).toBe('batch call failed: status 400')
    expect(seen.length).toBe(1)
  })

  test('sends the key and API version on every call, and never puts the key in an error', async () => {
    const { deps } = fake([new Error('a'), new Error('b'), new Error('c'), new Error('down')])
    let message = ''
    const seenHeaders: Array<Record<string, string>> = []
    const wrapped: BatchDeps = {
      ...deps,
      fetch: (url, init) => {
        seenHeaders.push(init.headers)
        return deps.fetch(url, init)
      },
    }
    try {
      await runBatch(wrapped, { apiKey: 'sk-ant-secret', requests, maxWaitMs: 1000 })
    } catch (error) {
      message = String((error as Error).message)
    }
    expect(message).toBe('batch call failed: down')
    expect(seenHeaders.every(h => h['x-api-key'] === 'sk-ant-secret' && h['anthropic-version'] === '2023-06-01')).toBe(true)
  })

  test('refuses more requests than one batch may hold before any call', async () => {
    const { deps, seen } = fake([])
    const many = Array.from({ length: 100_001 }, (_, i) => ({ custom_id: `j${i}`, params: {} }))
    let message = ''
    try {
      await runBatch(deps, { apiKey: 'k', requests: many, maxWaitMs: 1000 })
    } catch (error) {
      message = String((error as Error).message)
    }
    expect(message).toBe('batch call failed: 100001 requests is over the limit')
    expect(seen.length).toBe(0)
  })
})
