import { describe, expect, test } from 'claude-code/testing'

import { register } from '../hooks/register.js'

const KEY = 'sk-ant-test-key'
const PROMPT = 'FIX THE LOGIN BUG!!! it is NEVER saving the session in @src/auth.ts'
const REWRITE = 'Fix the login bug: the session is not saved in @src/auth.ts.'

type Step = { status: number; body: unknown; headers?: Record<string, string> } | Error

const okBody = (text: string) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] })
const rewriteOf = (text: string) => ({ status: 200, body: okBody(`<rewrite>${text}</rewrite>`) })

/** A stand-in for `$`: scripted HTTP replies, a manual clock, and recorders for everything shown. */
const fake = (steps: Step[]) => {
  const calls: { url: string; body: string; timeoutMs: number | undefined }[] = []
  const logs: string[] = []
  const toasts: string[] = []
  const statuses: (string | undefined)[] = []
  let t = 0
  const $ = {
    http: {
      fetch: async (url: string, init: { body?: string; timeoutMs?: number }) => {
        calls.push({ url, body: init.body ?? '', timeoutMs: init.timeoutMs })
        const step = steps.shift()
        if (step === undefined) throw new Error('no scripted reply')
        if (step instanceof Error) throw step
        return {
          status: step.status,
          ok: step.status < 300,
          headers: { 'request-id': 'req_9', ...step.headers },
          text: JSON.stringify(step.body),
        }
      },
    },
    clock: {
      now: async () => t,
      sleep: async (ms: number, o?: { signal?: AbortSignal }) => {
        if (o?.signal !== undefined) return new Promise<void>(() => {})
        t += ms
      },
    },
    ui: {
      log: (text: string) => void logs.push(text),
      toast: (text: string) => void toasts.push(text),
      status: (text?: string) => void statuses.push(text),
    },
  }
  return { $: $ as never, calls, logs, toasts, statuses }
}

const typed = { kind: 'composer' } as const
const event = (text: string, origin: object = typed) => ({ text, origin, wait: false }) as never
const passes = () => {
  const seen: { text: string }[] = []
  const next = async (e: { text: string }) => {
    seen.push(e)
    return { text: e.text }
  }
  return { next: next as never, seen }
}
const options = { apiKey: KEY, enabled: true, model: 'claude-haiku-5-5' }

/** Runs the real `register` against a capturing `on`, and hands back the hook it installed. */
let installedCatch: ((...args: unknown[]) => unknown) | undefined
const makeHandler = (opts: Record<string, string | boolean>) => {
  let hook: (...args: never[]) => Promise<unknown> = async () => undefined
  installedCatch = undefined
  const on = ((event: string, fn: typeof hook) => {
    expect(event).toBe('prompt.submit')
    hook = fn
    return { catch: (fn2: typeof installedCatch) => void (installedCatch = fn2) }
  }) as never
  register(on, opts as never)
  return hook as unknown as (...args: unknown[]) => Promise<unknown>
}

describe('handler', () => {
  test('sends the refined text on', async () => {
    const f = fake([rewriteOf(REWRITE)])
    const { next, seen } = passes()
    await makeHandler(options)(f.$, event(PROMPT), next)
    expect(seen.map(e => e.text)).toEqual([REWRITE])
    expect(f.calls.length).toBe(1)
    expect(f.statuses.at(-1)).toBeUndefined()
  })

  test('hands the host the deadline as the time limit of the call (M3L-411)', async () => {
    const f = fake([rewriteOf(REWRITE)])
    await makeHandler(options)(f.$, event(PROMPT), passes().next)
    expect(f.calls.map(c => c.timeoutMs)).toEqual([6500])
  })

  test('rewrites a prompt that starts with a Markdown heading (M3L-279)', async () => {
    const heading = '# Login bug\nFIX THE LOGIN BUG!!! it is NEVER saving the session in @src/auth.ts'
    const refined = '# Login bug\nFix the login bug: the session is not saved in @src/auth.ts.'
    const f = fake([rewriteOf(refined)])
    const { next, seen } = passes()
    await makeHandler(options)(f.$, event(heading), next)
    expect(f.calls.length).toBe(1)
    expect(seen.map(e => e.text)).toEqual([refined])
  })

  test('sends the original when the model leaves it unchanged', async () => {
    const f = fake([{ status: 200, body: okBody('<unchanged/>') }])
    const { next, seen } = passes()
    await makeHandler(options)(f.$, event(PROMPT), next)
    expect(seen.map(e => e.text)).toEqual([PROMPT])
  })

  test('logs a malformed reply and a guard refusal as refusals that name the request', async () => {
    const f = fake([
      { status: 200, body: okBody('Sure, here you go.') },
      rewriteOf(`${REWRITE} Also read src/session.ts.`),
      rewriteOf(PROMPT),
      { status: 200, body: okBody('<unchanged/>') },
    ])
    const { next, seen } = passes()
    const handle = makeHandler(options)
    for (let i = 0; i < 4; i += 1) await handle(f.$, event(PROMPT), next)
    expect(seen.map(e => e.text)).toEqual([PROMPT, PROMPT, PROMPT, PROMPT])
    expect(f.logs).toEqual([
      'm3l-prompt-optimizer: rewrite refused (malformed reply; req_9; images 0, mentions 1)',
      'm3l-prompt-optimizer: rewrite refused (paths or symbols changed; req_9; images 0, mentions 1)',
      'm3l-prompt-optimizer: left unchanged (req_9; images 0, mentions 1)',
      'm3l-prompt-optimizer: left unchanged (req_9; images 0, mentions 1)',
    ])
  })

  test('calls nothing for an origin other than the typed one', async () => {
    const f = fake([rewriteOf(REWRITE)])
    const { next, seen } = passes()
    for (const origin of [{ kind: 'scheduled-trigger' }, { kind: 'sdk' }, { kind: 'plugin', name: 'p' }]) {
      await makeHandler(options)(f.$, event(PROMPT, origin), next)
    }
    expect(f.calls.length).toBe(0)
    expect(seen.map(e => e.text)).toEqual([PROMPT, PROMPT, PROMPT])
  })

  test('calls nothing for a slash command, even when its text lost the slash (M3L-280)', async () => {
    const f = fake([rewriteOf(REWRITE)])
    const { next, seen } = passes()
    const run = { text: PROMPT, origin: typed, command: { name: 'probe-skill', args: PROMPT }, wait: false } as never
    await makeHandler(options)(f.$, run, next)
    expect(f.calls.length).toBe(0)
    expect(seen.map(e => e.text)).toEqual([PROMPT])
    expect(f.logs).toEqual(['m3l-prompt-optimizer: gate skipped (slash command)'])
  })

  test('logs why the gate skipped, and which kinds of token reached the hook', async () => {
    const f = fake([{ status: 200, body: okBody('<unchanged/>') }])
    const { next } = passes()
    const handle = makeHandler(options)
    await handle(f.$, event('/help'), next)
    await handle(f.$, event(PROMPT, { kind: 'sdk' }), next)
    const withTokens = 'compare [Image #1] to the design in @README.md and tell me what differs here'
    await handle(f.$, event(withTokens), next)
    expect(f.logs.some(l => l.includes('gate skipped (slash command)'))).toBe(true)
    expect(f.logs.some(l => l.includes('gate skipped (origin sdk)'))).toBe(true)
    expect(f.logs.some(l => l.includes('images 1, mentions 1'))).toBe(true)
    const shown = f.logs.join('\n')
    expect(shown.includes('README')).toBe(false)
    expect(shown.includes('compare')).toBe(false)
  })

  test('calls nothing without a key or when switched off', async () => {
    const f = fake([rewriteOf(REWRITE)])
    const { next, seen } = passes()
    await makeHandler({ ...options, apiKey: '' })(f.$, event(PROMPT), next)
    await makeHandler({ ...options, enabled: false })(f.$, event(PROMPT), next)
    expect(f.calls.length).toBe(0)
    expect(seen.length).toBe(2)
  })

  test('strips the raw escape and calls nothing', async () => {
    const f = fake([rewriteOf(REWRITE)])
    const { next, seen } = passes()
    await makeHandler(options)(f.$, event(`\\raw ${PROMPT}`), next)
    expect(f.calls.length).toBe(0)
    expect(seen.map(e => e.text)).toEqual([PROMPT])
  })

  test('sends the original on every failure', async () => {
    const failures: Step[][] = [
      [new Error('offline'), new Error('offline')],
      [
        { status: 529, body: { error: { message: 'busy' } } },
        { status: 529, body: { error: { message: 'busy' } } },
      ],
      [{ status: 200, body: okBody('Sure, here you go.') }],
      [{ status: 200, body: okBody('<rewrite>fix the login bug in src/auth.ts</rewrite>') }],
      [{ status: 200, body: { stop_reason: 'refusal', content: [] } }],
      [rewriteOf(`${REWRITE} Also read src/session.ts.`)],
      [rewriteOf(PROMPT)],
    ]
    for (const script of failures) {
      const f = fake([...script])
      const { next, seen } = passes()
      await makeHandler(options)(f.$, event(PROMPT), next)
      expect(seen.map(e => e.text)).toEqual([PROMPT])
    }
  })

  test('sends the original when something unexpected throws', async () => {
    const f = fake([rewriteOf(REWRITE)])
    ;(f.$ as { ui: { log: () => never } }).ui.log = () => {
      throw new Error('log sink broke')
    }
    const { next, seen } = passes()
    await makeHandler(options)(f.$, event(PROMPT), next)
    expect(seen.map(e => e.text)).toEqual([PROMPT])
  })

  test('installs a fallback that passes the prompt on as typed', async () => {
    makeHandler(options)
    expect(installedCatch).toBeDefined()
    const { next, seen } = passes()
    const e = event(PROMPT)
    await installedCatch?.(fake([]).$, e, next)
    expect(seen).toEqual([e])
  })

  test('names the request and the token counts when it pauses or skips', async () => {
    const rejected = { status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } }
    const withTokens = 'compare this to the design in @README.md and tell me what differs here'
    const f = fake([rejected])
    const { next, seen } = passes()
    const handle = makeHandler(options)
    await handle(f.$, event(withTokens), next)
    expect(seen.map(e => e.text)).toEqual([withTokens])
    const line = f.logs.find(l => l.includes('paused for this session'))
    expect(line?.includes('key rejected (401); req_9; images 0, mentions 1')).toBe(true)

    const g = fake([{ status: 404, body: { error: { message: 'nope' } } }])
    await makeHandler(options)(g.$, event(withTokens), passes().next)
    expect(g.logs.some(l => l.includes('skipped (status 404; req_9; images 0, mentions 1)'))).toBe(true)
  })

  test('describes the shape of a rejected key without revealing it', async () => {
    const rejected = { status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } }
    for (const [key, expected] of [
      ['sk-ant-test-key', 'key sk-ant- prefix yes, length 15'],
      ['***', 'key sk-ant- prefix no, length 3'],
      ['sk-ant-api03-abcdefghijklmnopqrstuvwxyz\n', 'key sk-ant- prefix yes, length 40, has whitespace'],
    ] as const) {
      const f = fake([rejected])
      await makeHandler({ ...options, apiKey: key })(f.$, event(PROMPT), passes().next)
      const line = f.logs.find(l => l.includes('paused for this session')) ?? ''
      expect(line.includes(expected)).toBe(true)
      expect(f.logs.join('\n').includes(key.trim())).toBe(false)
    }
  })

  test('pauses for the session after a spend limit and says so once', async () => {
    const limit = {
      status: 400,
      body: { error: { type: 'invalid_request_error', message: 'You have reached your specified workspace API usage limits.' } },
    }
    const f = fake([limit, rewriteOf(REWRITE)])
    const { next, seen } = passes()
    const handle = makeHandler(options)
    await handle(f.$, event(PROMPT), next)
    await handle(f.$, event(PROMPT), next)
    expect(f.calls.length).toBe(1)
    expect(f.toasts.length).toBe(1)
    expect(seen.map(e => e.text)).toEqual([PROMPT, PROMPT])
  })

  test('logs outcomes without the prompt, the rewrite or the key', async () => {
    const f = fake([rewriteOf(REWRITE), new Error('offline'), new Error('offline')])
    const { next } = passes()
    const handle = makeHandler(options)
    await handle(f.$, event(PROMPT), next)
    await handle(f.$, event(PROMPT), next)
    const shown = [...f.logs, ...f.toasts, ...f.statuses.map(String)].join('\n')
    expect(f.logs.length > 0).toBe(true)
    for (const secret of [KEY, 'login bug', 'auth.ts', 'NEVER']) expect(shown.includes(secret)).toBe(false)
  })
})
