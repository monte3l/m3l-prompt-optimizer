import { describe, expect, test } from 'claude-code/testing'

import { assessAdoption, parseRule } from '../evals/adoption.js'

const RULE = { maxWorseFewerP: 0.1, minBetterFewerP: 0.1, maxSliceWorseIncrease: 0.01 }

const row = (dimension: string, value: string, n: number, worse: number) => ({
  dimension,
  value,
  n,
  counts: { better: 0, equal: n - worse, unchanged: 0, worse, reverted: 0 },
})

/** A comparison that clears every check: B has clearly fewer worse, keeps its better, and no slice got worse. */
const passing = () => ({
  worse: { pBFewer: 0.03 },
  better: { pBFewer: 0.6 },
  slices: {
    a: [row('language', 'en', 200, 10), row('language', 'other', 100, 5)],
    b: [row('language', 'en', 200, 4), row('language', 'other', 100, 5)],
  },
})

describe('parseRule', () => {
  test('reads the three numbers', () => {
    expect(parseRule({ about: 'x', ...RULE })).toEqual(RULE)
  })

  test('names a missing or out-of-range field', () => {
    expect(() => parseRule({ maxWorseFewerP: 0.1, minBetterFewerP: 0.1 })).toThrow('maxSliceWorseIncrease')
    expect(() => parseRule({ ...RULE, maxWorseFewerP: '0.1' })).toThrow('maxWorseFewerP')
    expect(() => parseRule({ ...RULE, minBetterFewerP: 2 })).toThrow('minBetterFewerP')
    expect(() => parseRule(null)).toThrow('JSON object')
  })
})

describe('assessAdoption', () => {
  test('passes when every check is met', () => {
    const result = assessAdoption(RULE, passing())
    expect(result.isAdopted).toBe(true)
    expect(result.checks.map(c => c.name)).toEqual([
      'B has fewer worse rewrites',
      'B does not have fewer better rewrites',
      'slice language: en',
      'slice language: other',
    ])
  })

  test('fails when B does not have significantly fewer worse rewrites', () => {
    const result = assessAdoption(RULE, { ...passing(), worse: { pBFewer: 0.2 } })
    expect(result.isAdopted).toBe(false)
    expect(result.checks.find(c => c.name === 'B has fewer worse rewrites')?.isMet).toBe(false)
  })

  test('accepts a worse p exactly at the limit', () => {
    expect(assessAdoption(RULE, { ...passing(), worse: { pBFewer: 0.1 } }).isAdopted).toBe(true)
  })

  test('fails when B has significantly fewer better rewrites, and at the limit', () => {
    expect(assessAdoption(RULE, { ...passing(), better: { pBFewer: 0.05 } }).isAdopted).toBe(false)
    expect(assessAdoption(RULE, { ...passing(), better: { pBFewer: 0.1 } }).isAdopted).toBe(false)
  })

  test('fails when one slice gets worse by more than a point, even if the total improves', () => {
    const comparison = passing()
    // other: 5 of 100 worse in A, 7 of 100 in B, which is 2 points worse.
    comparison.slices.b = [row('language', 'en', 200, 2), row('language', 'other', 100, 7)]
    const result = assessAdoption(RULE, comparison)
    expect(result.isAdopted).toBe(false)
    const other = result.checks.find(c => c.name === 'slice language: other')
    expect(other?.isMet).toBe(false)
    expect(other?.detail).toBe('worse A 5.0%, B 7.0% (+2.0 pp), needs at most +1.0 pp')
  })

  test('accepts a slice exactly one point worse', () => {
    const comparison = passing()
    comparison.slices.b = [row('language', 'en', 200, 4), row('language', 'other', 100, 6)]
    expect(assessAdoption(RULE, comparison).isAdopted).toBe(true)
  })

  test('checks a slice that only one arm has, with the other arm at zero', () => {
    const comparison = passing()
    comparison.slices.b = [...comparison.slices.b, row('restriction', 'untagged', 10, 1)]
    const result = assessAdoption(RULE, comparison)
    expect(result.checks.find(c => c.name === 'slice restriction: untagged')?.isMet).toBe(false)
    expect(result.isAdopted).toBe(false)
  })
})
