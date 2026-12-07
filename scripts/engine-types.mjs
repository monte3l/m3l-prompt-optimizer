#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright the m3l-prompt-optimizer contributors
// SPDX-License-Identifier: MIT

/**
 * Keeps `vendor/engine-types/`, a snapshot of the types the engine writes to `.claude-plugin/types/`, in step with the
 * Claude Code version CI pins in `tools/ci/package.json`. A headless run never writes those types (UNVERIFIED.md), so CI
 * installs this snapshot before `tsc -p .`.
 *
 * There is no command that writes the types: the engine lays them only for a folder an interactive session loads
 * (Claude Code's plugin-authoring reference, "The types are the reference"). So a Claude Code bump cannot refresh the
 * snapshot in CI, and a snapshot older than the pin is a warning, not a failure.
 *
 *   node scripts/engine-types.mjs --check            fail on a missing pin, a snapshot with no version line or one newer
 *                                                    than the pin; warn when it is older than the pin
 *   node scripts/engine-types.mjs --install          copy the snapshot to .claude-plugin/types/ when that folder is absent
 *   node scripts/engine-types.mjs --refresh          copy .claude-plugin/types/ (written by an interactive session) to the
 *                                                    snapshot, when it is newer than the snapshot and no newer than the pin
 *   node scripts/engine-types.mjs --refresh-if-newer the same, silent and never failing: the SessionEnd hook in
 *                                                    .claude/settings.json runs it so a session refreshes the snapshot
 */
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { pinnedVersionOf, shouldRefresh, snapshotStatus, writtenByOf } from './lib/engine-types.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const vendored = join(root, 'vendor/engine-types')
const live = join(root, '.claude-plugin/types')
const header = 'claude-code/index.d.ts'

const mode = process.argv[2]
if (!['--check', '--install', '--refresh', '--refresh-if-newer'].includes(mode ?? '')) {
  console.error('usage: node scripts/engine-types.mjs --check | --install | --refresh | --refresh-if-newer')
  process.exit(2)
}

const pinned = pinnedVersionOf(readFileSync(join(root, 'tools/ci/package.json'), 'utf8'))
const versionIn = dir => (existsSync(join(dir, header)) ? writtenByOf(readFileSync(join(dir, header), 'utf8')) : null)
// The folder's own .gitignore is `*`, which would hide the copy from git.
const copy = (from, to) => cpSync(from, to, { recursive: true, filter: path => !path.endsWith('.gitignore') })

function fail(message) {
  console.error(message)
  process.exit(1)
}

if (mode === '--check') {
  const status = snapshotStatus(pinned, versionIn(vendored))
  if (status.level === 'fail') fail(`vendor/engine-types: ${status.message}`)
  if (status.level === 'warn') {
    // An annotation on the run, so the lag is seen without failing the check.
    const line = `vendor/engine-types: ${status.message}`
    console.log(process.env.GITHUB_ACTIONS === 'true' ? `::warning title=Engine types behind the pin::${line}` : `warning: ${line}`)
  } else {
    console.log(`vendor/engine-types matches the pinned Claude Code ${pinned}`)
  }
} else if (mode === '--install') {
  if (existsSync(live)) {
    console.log('.claude-plugin/types/ already exists; left as the engine wrote it')
  } else {
    copy(vendored, live)
    console.log('installed vendor/engine-types into .claude-plugin/types/')
  }
} else {
  const quiet = mode === '--refresh-if-newer'
  const liveVersion = versionIn(live)
  if (!shouldRefresh(pinned, versionIn(vendored), liveVersion)) {
    if (quiet) process.exit(0)
    fail(
      liveVersion === null
        ? '.claude-plugin/types: no engine-written copy; load the mod once in an interactive `claude --plugin-dir .` session'
        : `.claude-plugin/types: written by Claude Code ${liveVersion}; --refresh takes a copy newer than the snapshot (${versionIn(vendored)}) and no newer than the pin (${pinned})`,
    )
  }
  rmSync(vendored, { recursive: true, force: true })
  copy(live, vendored)
  console.log(`refreshed vendor/engine-types from Claude Code ${liveVersion}`)
}
