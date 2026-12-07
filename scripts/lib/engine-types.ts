// SPDX-FileCopyrightText: Copyright the m3l-prompt-optimizer contributors
// SPDX-License-Identifier: MIT

/** Pure helpers for `scripts/engine-types.mjs`, which keeps the vendored copy of the engine's types in step with the CI Claude Code pin. */

/** The `@anthropic-ai/claude-code` version in `tools/ci/package.json`, or null when absent or not an exact version. */
export function pinnedVersionOf(packageJson: string): string | null {
  try {
    const version = JSON.parse(packageJson)?.dependencies?.['@anthropic-ai/claude-code']
    return typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version) ? version : null
  } catch {
    return null
  }
}

/** The version named on the first line of an engine-written declaration file ("// Written by Claude Code 2.1.329."), or null. */
export function writtenByOf(declarations: string): string | null {
  return /^\/\/ Written by Claude Code (\d+\.\d+\.\d+)\./.exec(declarations)?.[1] ?? null
}

/** Compares two exact `x.y.z` versions: negative when `a` is older, zero when equal, positive when newer. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

/**
 * Whether the snapshot can stand in for the pinned engine's types. A snapshot older than the pin is only a warning:
 * the engine lays its types for an interactive session alone (no command, no headless run), so a Claude Code bump
 * cannot refresh it in CI. `tsc -p .` against the snapshot and the `plugin` lane's `claude plugin validate` and
 * `claude plugin test` on the pinned version stay the gates. A missing pin, a snapshot with no version line, or one
 * newer than the pin fails.
 */
export function snapshotStatus(
  pinned: string | null,
  snapshot: string | null,
): { level: 'ok' } | { level: 'warn' | 'fail'; message: string } {
  if (pinned === null) return { level: 'fail', message: 'tools/ci/package.json has no exact @anthropic-ai/claude-code version' }
  if (snapshot === null) return { level: 'fail', message: 'the snapshot has no "Written by Claude Code" first line' }
  const order = compareVersions(snapshot, pinned)
  if (order > 0) {
    return { level: 'fail', message: `the snapshot was written by Claude Code ${snapshot}, newer than the ${pinned} CI pins` }
  }
  if (order < 0) {
    return {
      level: 'warn',
      message: `the snapshot was written by Claude Code ${snapshot} and CI pins ${pinned}; an interactive session on ${pinned} refreshes it (node scripts/engine-types.mjs --refresh)`,
    }
  }
  return { level: 'ok' }
}

/** Whether an engine-written copy should replace the snapshot: it must be newer than the snapshot and no newer than the pin. */
export function shouldRefresh(pinned: string | null, snapshot: string | null, live: string | null): boolean {
  if (pinned === null || live === null) return false
  if (compareVersions(live, pinned) > 0) return false
  return snapshot === null || compareVersions(live, snapshot) > 0
}
