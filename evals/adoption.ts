/**
 * The adoption rule for a prompt change, kept as data in evals/adoption.json so the bar is fixed in a
 * commit before a comparison runs and cannot be read differently afterwards. Arm A is the baseline.
 *
 * - `maxWorseFewerP`: the one-sided McNemar p that B has fewer worse rewrites must be at most this.
 * - `minBetterFewerP`: the one-sided McNemar p that B has fewer better rewrites must be above this.
 * - `maxSliceWorseIncrease`: in every slice (evals/slices.ts), B's worse share may exceed A's by at most
 *   this much, as a fraction (0.01 is one percentage point).
 */
export type AdoptionRule = { maxWorseFewerP: number; minBetterFewerP: number; maxSliceWorseIncrease: number }

type SliceRow = { dimension: string; value: string; n: number; counts: Record<string, number> }

export type ComparisonResult = {
  worse: { pBFewer: number }
  better: { pBFewer: number }
  slices: { a: readonly SliceRow[]; b: readonly SliceRow[] }
}

export type Check = { name: string; isMet: boolean; detail: string }

const FIELDS = ['maxWorseFewerP', 'minBetterFewerP', 'maxSliceWorseIncrease'] as const

/** Reads the rule from parsed JSON, or throws naming the field that is missing or out of range. */
export const parseRule = (data: unknown): AdoptionRule => {
  if (typeof data !== 'object' || data === null) throw new Error('the adoption rule must be a JSON object')
  const record = data as Record<string, unknown>
  for (const field of FIELDS) {
    const value = record[field]
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)
      throw new Error(`the adoption rule needs "${field}" as a number from 0 to 1`)
  }
  return {
    maxWorseFewerP: record.maxWorseFewerP as number,
    minBetterFewerP: record.minBetterFewerP as number,
    maxSliceWorseIncrease: record.maxSliceWorseIncrease as number,
  }
}

const share = (r: SliceRow | undefined): number => (r === undefined || r.n === 0 ? 0 : (r.counts.worse ?? 0) / r.n)
const pct = (x: number): string => `${(x * 100).toFixed(1)}%`
const pp = (x: number): string => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)} pp`

/** Every check of the rule on one comparison, and whether all of them are met. */
export const assessAdoption = (rule: AdoptionRule, result: ComparisonResult): { isAdopted: boolean; checks: Check[] } => {
  const checks: Check[] = [
    {
      name: 'B has fewer worse rewrites',
      isMet: result.worse.pBFewer <= rule.maxWorseFewerP,
      detail: `p ${result.worse.pBFewer.toFixed(4)}, needs at most ${rule.maxWorseFewerP}`,
    },
    {
      name: 'B does not have fewer better rewrites',
      isMet: result.better.pBFewer > rule.minBetterFewerP,
      detail: `p ${result.better.pBFewer.toFixed(4)}, needs above ${rule.minBetterFewerP}`,
    },
  ]
  // Both arms count the same pairs, so they have the same slices; a slice found in only one arm is
  // still checked, with the other arm's share taken as 0.
  const same = (x: SliceRow) => (y: SliceRow) => x.dimension === y.dimension && x.value === y.value
  const { a: rowsA, b: rowsB } = result.slices
  for (const row of [...rowsA, ...rowsB.filter(r => !rowsA.some(same(r)))]) {
    const a = share(rowsA.find(same(row)))
    const b = share(rowsB.find(same(row)))
    checks.push({
      name: `slice ${row.dimension}: ${row.value}`,
      isMet: b - a <= rule.maxSliceWorseIncrease + 1e-12,
      detail: `worse A ${pct(a)}, B ${pct(b)} (${pp(b - a)}), needs at most ${pp(rule.maxSliceWorseIncrease)}`,
    })
  }
  return { isAdopted: checks.every(c => c.isMet), checks }
}
