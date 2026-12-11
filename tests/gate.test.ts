import { describe, expect, test } from 'claude-code/testing'

import { shouldRewrite } from '../hooks/gate.js'

const GOOD = 'please make the settings page remember which tab was open last'
const on = { enabled: true, hasKey: true, isLatched: false }
const composer = { kind: 'composer' } as const

describe('gate', () => {
  test('passes an ordinary typed prompt', () => {
    expect(shouldRewrite({ text: GOOD, origin: composer }, on)).toEqual({ isGo: true })
  })

  test('skips every origin except the typed one', () => {
    const others = [
      { kind: 'scheduled-trigger' },
      { kind: 'sdk' },
      { kind: 'plugin', name: 'x' },
      { kind: 'peer' },
      { kind: 'task-notification' },
      { kind: 'bridge' },
      { kind: 'unclassified' },
    ] as const
    for (const origin of others) {
      expect(shouldRewrite({ text: GOOD, origin }, on).isGo).toBe(false)
    }
  })

  test('skips a submission the engine marks as a command, whatever its text', () => {
    const command = { name: 'probe-skill', args: GOOD }
    expect(shouldRewrite({ text: GOOD, origin: composer, command }, on)).toEqual({ isGo: false, reason: 'slash command' })
    expect(shouldRewrite({ text: `\\raw ${GOOD}`, origin: composer, command }, on)).toEqual({ isGo: false, reason: 'slash command' })
  })

  test('skips slash commands and bash mode', () => {
    for (const lead of ['/loop 5m check the deploy status', '!ls -la the whole directory now']) {
      expect(shouldRewrite({ text: lead, origin: composer }, on).isGo).toBe(false)
    }
  })

  test('sends a prompt that starts with a Markdown heading, since # is no longer a shortcut', () => {
    for (const text of ['# Task\nadd retry logic to the upload client and log each attempt', `  ## Context\n${GOOD}`]) {
      expect(shouldRewrite({ text, origin: composer }, on)).toEqual({ isGo: true })
    }
  })

  test('skips a prompt with a paste', () => {
    const text = `${GOOD}\n<pasted_content id="1">\nstack trace here\n</pasted_content id="1">`
    expect(shouldRewrite({ text, origin: composer }, on).isGo).toBe(false)
  })

  test('skips very short and very long prompts', () => {
    expect(shouldRewrite({ text: 'fix it', origin: composer }, on).isGo).toBe(false)
    expect(shouldRewrite({ text: 'word '.repeat(1000), origin: composer }, on).isGo).toBe(false)
  })

  test('skips when disabled, keyless or latched off', () => {
    expect(shouldRewrite({ text: GOOD, origin: composer }, { ...on, enabled: false }).isGo).toBe(false)
    expect(shouldRewrite({ text: GOOD, origin: composer }, { ...on, hasKey: false }).isGo).toBe(false)
    expect(shouldRewrite({ text: GOOD, origin: composer }, { ...on, isLatched: true }).isGo).toBe(false)
  })

  test('honours the raw escape and strips it', () => {
    const r = shouldRewrite({ text: `\\raw ${GOOD}`, origin: composer }, on)
    expect(r).toEqual({ isGo: false, reason: 'raw escape', text: GOOD })
  })

  test('says why it skipped, never quoting the prompt', () => {
    const why = (text: string, origin: object = composer, cfg = on) => {
      const r = shouldRewrite({ text, origin } as never, cfg)
      return r.isGo ? 'go' : r.reason
    }
    expect(why(GOOD, { kind: 'scheduled-trigger' })).toBe('origin scheduled-trigger')
    expect(why(GOOD, { kind: 'sdk' })).toBe('origin sdk')
    expect(why('/loop 5m check the deploy status')).toBe('slash command')
    expect(why('!ls -la the whole directory now')).toBe('bash mode')
    expect(why(`${GOOD}\n<pasted_content id="1">x</pasted_content id="1">`)).toBe('paste')
    expect(why('fix it')).toBe('too short')
    expect(why('word '.repeat(1000))).toBe('too long')
    expect(why(GOOD, composer, { ...on, enabled: false })).toBe('switched off')
    expect(why(GOOD, composer, { ...on, hasKey: false })).toBe('no key')
    expect(why(GOOD, composer, { ...on, isLatched: true })).toBe('paused')
  })
})

describe('gate size edges', () => {
  const why = (text: string) => {
    const r = shouldRewrite({ text, origin: composer }, on)
    return r.isGo ? 'go' : r.reason
  }
  const MIN = 'a b c d eeeeeeeeeeeeeeeee'

  test('passes a prompt of exactly the minimum length and word count', () => {
    expect([MIN.length, MIN.split(' ').length]).toEqual([25, 5])
    expect(why(MIN)).toBe('go')
  })

  test('skips a prompt one character under the minimum length', () => {
    expect(why(MIN.slice(0, -1))).toBe('too short')
  })

  test('skips four words however long they are, and passes the fifth', () => {
    expect(why('extraordinarily lengthy words only')).toBe('too short')
    expect(why('extraordinarily lengthy words only here')).toBe('go')
  })

  test('measures the trimmed text, not the padded one', () => {
    expect(why(`   ${MIN.slice(0, -1)}   `)).toBe('too short')
    expect(why(`   ${MIN}   `)).toBe('go')
  })

  test('passes exactly the maximum length and skips one character more', () => {
    const prompt = (length: number) => `${'word '.repeat(length / 5)}`.slice(0, length - 1) + 'x'
    expect(prompt(4000).length).toBe(4000)
    expect(why(prompt(4000))).toBe('go')
    expect(why(prompt(4001))).toBe('too long')
    expect(why(`  ${prompt(4000)}  `)).toBe('go')
  })
})
