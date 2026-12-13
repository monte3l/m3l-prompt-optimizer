import { describe, expect, test } from 'claude-code/testing'

import { lengthBucket, pairedSliceTable, sliceTable, tallySlices, untagged } from '../evals/slices.js'

describe('lengthBucket', () => {
  test('puts 79 under 80, 80 and 300 in the middle and 301 over 300', () => {
    expect(lengthBucket(79)).toBe('under 80')
    expect(lengthBucket(80)).toBe('80 to 300')
    expect(lengthBucket(300)).toBe('80 to 300')
    expect(lengthBucket(301)).toBe('over 300')
  })
})

describe('untagged', () => {
  test('names every prompt with a missing or invalid tag', () => {
    const cases = [
      { id: 'ok', prompt: 'x', lang: 'en', restriction: false },
      { id: 'ok-other', prompt: 'x', lang: 'other', restriction: true },
      { id: 'no-lang', prompt: 'x', restriction: false },
      { id: 'bad-lang', prompt: 'x', lang: 'it', restriction: false },
      { id: 'no-restriction', prompt: 'x', lang: 'en' },
      { id: 'string-restriction', prompt: 'x', lang: 'en', restriction: 'yes' },
    ]
    expect(untagged(cases)).toEqual(['no-lang', 'bad-lang', 'no-restriction', 'string-restriction'])
  })
})

describe('tallySlices', () => {
  const short = 'a'.repeat(10)
  const mid = 'b'.repeat(100)
  const entries = [
    { c: { prompt: short, lang: 'en', restriction: false }, outcome: 'better' },
    { c: { prompt: short, lang: 'en', restriction: true }, outcome: 'worse' },
    { c: { prompt: mid, lang: 'other', restriction: true }, outcome: 'equal' },
    { c: { prompt: mid, lang: 'other', restriction: false }, outcome: 'unchanged' },
    // A private row: no prompt, its length kept as a count, no tags.
    { c: { chars: 400 }, outcome: 'reverted' },
  ]
  const rows = tallySlices(entries)
  const row = (dimension: string, value: string) => rows.find(r => r.dimension === dimension && r.value === value)

  test('counts each outcome in every slice of every dimension', () => {
    expect(row('language', 'en')).toEqual({
      dimension: 'language',
      value: 'en',
      n: 2,
      counts: { better: 1, equal: 0, unchanged: 0, worse: 1, reverted: 0 },
    })
    expect(row('language', 'other')?.counts).toEqual({ better: 0, equal: 1, unchanged: 1, worse: 0, reverted: 0 })
    expect(row('restriction', 'yes')?.counts).toEqual({ better: 0, equal: 1, unchanged: 0, worse: 1, reverted: 0 })
    expect(row('restriction', 'no')?.counts).toEqual({ better: 1, equal: 0, unchanged: 1, worse: 0, reverted: 0 })
    expect(row('length', 'under 80')?.n).toBe(2)
    expect(row('length', '80 to 300')?.n).toBe(2)
  })

  test('slices a private row by its kept length and shows it as untagged', () => {
    expect(row('length', 'over 300')?.counts.reverted).toBe(1)
    expect(row('language', 'untagged')?.n).toBe(1)
    expect(row('restriction', 'untagged')?.n).toBe(1)
  })

  test('leaves out a slice with no entries', () => {
    const tagged = tallySlices(entries.slice(0, 4))
    expect(tagged.some(r => r.value === 'untagged')).toBe(false)
    expect(tagged.some(r => r.value === 'over 300')).toBe(false)
  })

  test('counts length in characters, not UTF-16 units', () => {
    // 79 characters, but 158 UTF-16 units, because each emoji is a surrogate pair.
    const text = '😀'.repeat(79)
    const lengthRow = tallySlices([{ c: { prompt: text, lang: 'en', restriction: false }, outcome: 'better' }]).find(
      r => r.dimension === 'length',
    )
    expect(lengthRow?.value).toBe('under 80')
  })
})

describe('sliceTable', () => {
  test('prints the counts and the worse share of each slice', () => {
    const lines = sliceTable([
      { dimension: 'language', value: 'en', n: 4, counts: { better: 2, equal: 1, unchanged: 0, worse: 1, reverted: 0 } },
    ])
    expect(lines[0]).toBe('| slice | decided | better | equal | unchanged | worse | reverted | worse share |')
    expect(lines[2]).toBe('| language: en | 4 | 2 | 1 | 0 | 1 | 0 | 25.0% |')
  })
})

describe('pairedSliceTable', () => {
  test('puts both arms of a slice on one row', () => {
    const a = [{ dimension: 'length', value: 'under 80', n: 10, counts: { better: 5, equal: 3, unchanged: 1, worse: 1, reverted: 0 } }]
    const b = [{ dimension: 'length', value: 'under 80', n: 10, counts: { better: 6, equal: 4, unchanged: 0, worse: 0, reverted: 0 } }]
    expect(pairedSliceTable(a, b)[2]).toBe('| length: under 80 | 10 | 5 / 3 / 1 | 6 / 4 / 0 | 10.0% | 0.0% |')
  })
})
