/**
 * Slices of the eval prompts, so a result can be read per kind of prompt and not only in total.
 * A change that helps English prompts can still hurt prompts in other languages or prompts that
 * carry a restriction, and the total hides that.
 *
 * Language and restriction are tags on each prompt (`lang`, `restriction`), set by hand because
 * neither can be read off the text reliably. Length is measured, so it cannot drift from the text.
 */

/**
 * The tags a prompt file carries. A private prompt file may leave them out. A private row keeps
 * `chars`, the prompt's length, in place of the prompt, so it can be sliced without quoting it.
 */
export type SliceTags = { id?: string; prompt?: string; chars?: number; lang?: unknown; restriction?: unknown }

/** Length in characters (code points, so an accented letter counts once). */
export const charCount = (text: string): number => [...text].length

export type Dimension = { name: string; values: readonly string[]; of: (c: SliceTags) => string }

/** The slice a prompt without a language or restriction tag falls in; only private files may have it. */
export const UNTAGGED = 'untagged'

export const LANGS: readonly string[] = ['en', 'other']

/** The length slice of a prompt `n` characters long. */
export const lengthBucket = (n: number): string => {
  if (n < 80) return 'under 80'
  if (n <= 300) return '80 to 300'
  return 'over 300'
}

export const DIMENSIONS: readonly Dimension[] = [
  {
    name: 'language',
    values: [...LANGS, UNTAGGED],
    of: c => (typeof c.lang === 'string' && LANGS.includes(c.lang) ? c.lang : UNTAGGED),
  },
  {
    name: 'restriction',
    values: ['yes', 'no', UNTAGGED],
    of: c => (c.restriction === true ? 'yes' : c.restriction === false ? 'no' : UNTAGGED),
  },
  {
    name: 'length',
    values: ['under 80', '80 to 300', 'over 300'],
    of: c => lengthBucket(c.prompt === undefined ? (c.chars ?? 0) : charCount(c.prompt)),
  },
]

/** Ids of prompts whose `lang` or `restriction` tag is missing or not one of the allowed values. */
export const untagged = (cases: readonly SliceTags[]): string[] =>
  cases
    .filter(c => !(typeof c.lang === 'string' && LANGS.includes(c.lang)) || typeof c.restriction !== 'boolean')
    .map(c => c.id ?? '(no id)')

/** The outcomes a slice table shows, in this order. */
export const SLICE_OUTCOMES: readonly string[] = ['better', 'equal', 'unchanged', 'worse', 'reverted']

export type SliceRow = { dimension: string; value: string; n: number; counts: Record<string, number> }

/**
 * Counts outcomes per slice. `entries` holds one outcome for one prompt (a sample, or one arm of a pair);
 * pass only decided outcomes, because a failed call says nothing about the prompt. A slice with no entries
 * is left out, so a run without untagged prompts shows no untagged row.
 */
export const tallySlices = (entries: readonly { c: SliceTags; outcome: string }[]): SliceRow[] =>
  DIMENSIONS.flatMap(d =>
    d.values
      .map(value => {
        const inSlice = entries.filter(e => d.of(e.c) === value)
        const counts = Object.fromEntries(SLICE_OUTCOMES.map(o => [o, inSlice.filter(e => e.outcome === o).length]))
        return { dimension: d.name, value, n: inSlice.length, counts }
      })
      .filter(row => row.n > 0),
  )

const share = (k: number, n: number): string => (n === 0 ? '0.0%' : `${((k / n) * 100).toFixed(1)}%`)

/** A Markdown table of one tally: a row per slice, counts per outcome and the worse share. */
export const sliceTable = (rows: readonly SliceRow[]): string[] => [
  `| slice | decided | ${SLICE_OUTCOMES.join(' | ')} | worse share |`,
  `| --- | --- | ${SLICE_OUTCOMES.map(() => '---').join(' | ')} | --- |`,
  ...rows.map(
    r =>
      `| ${r.dimension}: ${r.value} | ${r.n} | ${SLICE_OUTCOMES.map(o => r.counts[o] ?? 0).join(' | ')} | ${share(r.counts.worse ?? 0, r.n)} |`,
  ),
]

/** Two tallies of the same entries side by side, for the two arms of a comparison. */
export const pairedSliceTable = (a: readonly SliceRow[], b: readonly SliceRow[]): string[] => {
  const cell = (r: SliceRow | undefined): string =>
    r === undefined ? '0 / 0 / 0' : `${r.counts.better ?? 0} / ${r.counts.equal ?? 0} / ${r.counts.worse ?? 0}`
  const worse = (r: SliceRow | undefined): string => (r === undefined ? '0.0%' : share(r.counts.worse ?? 0, r.n))
  return [
    `| slice | decided pairs | A better / equal / worse | B better / equal / worse | A worse share | B worse share |`,
    `| --- | --- | --- | --- | --- | --- |`,
    ...a.map(ra => {
      const rb = b.find(r => r.dimension === ra.dimension && r.value === ra.value)
      return `| ${ra.dimension}: ${ra.value} | ${ra.n} | ${cell(ra)} | ${cell(rb)} | ${worse(ra)} | ${worse(rb)} |`
    }),
  ]
}
