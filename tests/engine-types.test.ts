import { describe, expect, test } from 'claude-code/testing'

import { compareVersions, pinnedVersionOf, shouldRefresh, snapshotStatus, writtenByOf } from '../scripts/lib/engine-types.js'

describe('pinnedVersionOf', () => {
  test('reads the exact Claude Code version', () => {
    expect(pinnedVersionOf('{"dependencies":{"@anthropic-ai/claude-code":"2.1.329"}}')).toBe('2.1.329')
  })

  test('returns null for a range, a missing entry or invalid JSON', () => {
    expect(pinnedVersionOf('{"dependencies":{"@anthropic-ai/claude-code":"^2.1.329"}}')).toBe(null)
    expect(pinnedVersionOf('{"dependencies":{}}')).toBe(null)
    expect(pinnedVersionOf('not json')).toBe(null)
  })
})

describe('writtenByOf', () => {
  test('reads the version on the first line', () => {
    expect(writtenByOf('// Written by Claude Code 2.1.329.\n// more')).toBe('2.1.329')
  })

  test('returns null when the first line is something else', () => {
    expect(writtenByOf('// Claude Code function hooks\n// Written by Claude Code 2.1.329.')).toBe(null)
    expect(writtenByOf('')).toBe(null)
  })
})

describe('compareVersions', () => {
  test('orders by major, minor, then patch, numerically', () => {
    expect(compareVersions('2.1.329', '2.1.329')).toBe(0)
    expect(compareVersions('2.1.329', '2.1.337') < 0).toBe(true)
    expect(compareVersions('2.1.40', '2.1.337') < 0).toBe(true)
    expect(compareVersions('2.2.0', '2.1.999') > 0).toBe(true)
    expect(compareVersions('3.0.0', '2.9.9') > 0).toBe(true)
  })
})

describe('snapshotStatus', () => {
  test('accepts a snapshot written by the pinned version', () => {
    expect(snapshotStatus('2.1.329', '2.1.329').level).toBe('ok')
  })

  test('only warns on a snapshot older than the pin, and names the refresh command', () => {
    const status = snapshotStatus('2.1.337', '2.1.332')
    expect(status.level).toBe('warn')
    expect(status.level !== 'ok' && status.message.includes('--refresh')).toBe(true)
  })

  test('fails on a snapshot newer than the pin', () => {
    const status = snapshotStatus('2.1.332', '2.1.337')
    expect(status.level).toBe('fail')
    expect(status.level !== 'ok' && status.message.includes('newer')).toBe(true)
  })

  test('fails on a missing pin or a missing snapshot version', () => {
    const noPin = snapshotStatus(null, '2.1.329')
    const noLine = snapshotStatus('2.1.329', null)
    expect(noPin.level).toBe('fail')
    expect(noPin.level !== 'ok' && noPin.message.includes('no exact')).toBe(true)
    expect(noLine.level).toBe('fail')
    expect(noLine.level !== 'ok' && noLine.message.includes('first line')).toBe(true)
  })
})

describe('shouldRefresh', () => {
  test('takes an engine-written copy newer than the snapshot and no newer than the pin', () => {
    expect(shouldRefresh('2.1.337', '2.1.332', '2.1.337')).toBe(true)
    expect(shouldRefresh('2.1.337', '2.1.332', '2.1.335')).toBe(true)
    expect(shouldRefresh('2.1.337', null, '2.1.337')).toBe(true)
  })

  test('leaves the snapshot when the copy is missing, not newer, or past the pin', () => {
    expect(shouldRefresh('2.1.337', '2.1.332', null)).toBe(false)
    expect(shouldRefresh('2.1.337', '2.1.337', '2.1.337')).toBe(false)
    expect(shouldRefresh('2.1.337', '2.1.335', '2.1.332')).toBe(false)
    expect(shouldRefresh('2.1.337', '2.1.332', '2.1.340')).toBe(false)
    expect(shouldRefresh(null, '2.1.332', '2.1.337')).toBe(false)
  })
})
