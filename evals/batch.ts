// Message Batches for the eval judge: many judge requests sent as one batch, waited for, and read back by
// custom_id. The judge request goes in unchanged. A batch costs half as much as the same calls made one by one,
// and the eval waits for every verdict anyway. The rewriter never goes through here: the mod makes one call per
// prompt, and the eval measures that call as the mod makes it.

export type BatchDeps = {
  fetch: (
    url: string,
    init: { method: string; headers: Record<string, string>; body?: string },
  ) => Promise<{ status: number; text: string }>
  sleep: (ms: number) => Promise<void>
  now: () => Promise<number>
}

export type BatchRequest = { custom_id: string; params: unknown }

/** One request's result: the message when it succeeded, otherwise why there is none. */
export type BatchResult = { type: 'succeeded'; message: unknown } | { type: 'errored' | 'canceled' | 'expired' | 'missing'; detail: string }

export const BATCHES_URL = 'https://api.anthropic.com/v1/messages/batches'

/** The API's limit on requests in one batch. */
export const BATCH_MAX_REQUESTS = 100_000

/** How long to wait before the next status check: 5 seconds, doubling to a ceiling of one minute. */
export const pollDelay = (attempt: number): number => Math.min(5000 * 2 ** attempt, 60_000)

const field = (value: unknown, key: string): unknown =>
  value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined

/** Reads a results file: one JSON object per line, keyed by custom_id. A line that does not parse is left out. */
export const readResults = (text: string): Map<string, BatchResult> => {
  const results = new Map<string, BatchResult>()
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    let entry: unknown
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    const id = field(entry, 'custom_id')
    const result = field(entry, 'result')
    if (typeof id !== 'string') continue
    const type = field(result, 'type')
    if (type === 'succeeded') results.set(id, { type, message: field(result, 'message') })
    else if (type === 'errored' || type === 'canceled' || type === 'expired') {
      const error = field(field(result, 'error'), 'error') ?? field(result, 'error')
      const detail = String(field(error, 'type') ?? field(error, 'message') ?? type).slice(0, 80)
      results.set(id, { type, detail })
    }
  }
  return results
}

/**
 * Sends `requests` as one batch and waits until it has ended. Past `maxWaitMs` the batch is canceled, and the
 * requests it had not run come back as canceled. Every request gets a result; one with no line in the
 * results file is "missing". The create, status and results calls are retried like a judge call.
 */
export const runBatch = async (
  deps: BatchDeps,
  options: { apiKey: string; requests: BatchRequest[]; maxWaitMs: number },
): Promise<{ id: string; isCanceled: boolean; results: Map<string, BatchResult> }> => {
  const { apiKey, requests, maxWaitMs } = options
  if (requests.length > BATCH_MAX_REQUESTS) throw new Error(`batch call failed: ${requests.length} requests is over the limit`)
  const headers = { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }

  const call = async (method: string, url: string, body?: unknown): Promise<string> => {
    for (let attempt = 0; ; attempt += 1) {
      let res: { status: number; text: string }
      try {
        res = await deps.fetch(url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
      } catch (error) {
        if (attempt === 3) throw new Error(`batch call failed: ${String(field(error, 'message') ?? error).slice(0, 80)}`)
        await deps.sleep(1000 * 2 ** attempt)
        continue
      }
      if (res.status === 200) return res.text
      if (![429, 500, 529].includes(res.status) || attempt === 3) throw new Error(`batch call failed: status ${res.status}`)
      await deps.sleep(1000 * 2 ** attempt)
    }
  }

  let batch: unknown = JSON.parse(await call('POST', BATCHES_URL, { requests }))
  const id = field(batch, 'id')
  if (typeof id !== 'string') throw new Error('batch call failed: no batch id')
  const started = await deps.now()
  let isCanceled = false
  for (let attempt = 0; field(batch, 'processing_status') !== 'ended'; attempt += 1) {
    if (!isCanceled && (await deps.now()) - started > maxWaitMs) {
      await call('POST', `${BATCHES_URL}/${id}/cancel`)
      isCanceled = true
    }
    await deps.sleep(pollDelay(attempt))
    batch = JSON.parse(await call('GET', `${BATCHES_URL}/${id}`))
  }

  const url = field(batch, 'results_url')
  const results = typeof url === 'string' ? readResults(await call('GET', url)) : new Map<string, BatchResult>()
  for (const request of requests)
    if (!results.has(request.custom_id)) results.set(request.custom_id, { type: 'missing', detail: 'no result line' })
  return { id, isCanceled, results }
}
