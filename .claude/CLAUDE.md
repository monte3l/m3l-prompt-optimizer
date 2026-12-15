# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**This file lives in `.claude/`, not the repository root.** The repository root is the plugin root, and `claude plugin validate --strict .` fails on a `CLAUDE.md` there.

## What this is

A Claude Code mod (plugin) that rewrites prompts the user types, using Claude
Haiku 5.5 and Anthropic's prompt-engineering guidance. The mod has no
package.json, no npm install and no build (only CI has npm packages, under
`tools/ci` and `tools/test`): the Claude Code engine loads the TypeScript
in `hooks/` directly and supplies the `claude-code` and `claude-code/testing`
modules. The README is the user-facing spec. `UNVERIFIED.md` records which host
behaviours were confirmed by live probes, and `docs/research-notes.md` traces
each system-prompt rule to its source.

## Commands

| Command | What it does |
| --- | --- |
| `claude plugin test .` | Runs every `*.test.ts` under the folder. There is no single-test filter; to run one file, point it at a scratch folder holding only that test, or run the whole suite (it is fast) |
| `claude plugin validate --strict .` | Checks the manifest, hook shape and the `$` calls the mod makes |
| `node tools/ci/check-plugin-metadata.mjs --repo monte3l/m3l-prompt-optimizer` | The org's plugin metadata check, which `verify.yml` runs in the `plugin` lane: `description` in `.claude-plugin/plugin.json` equals the GitHub repository description, and `keywords`, if set, equal its topics. Needs `gh` signed in. It compares with the live repository, so change the GitHub setting first (`gh repo edit`), then the manifest. The file is the org's verbatim starter and lives in `tools/ci/`, not `bin/`, because a plugin's top-level `bin/` goes on the `PATH` of every user's Bash tool. Biome does not lint it (`biome.json` `files.includes` does not list `tools/`) |
| `tsc -p .` | Type-checks. `tsconfig.json` extends `.claude-plugin/types/tsconfig.json`, which is gitignored and written by the engine when an interactive `claude --plugin-dir .` session loads this folder (`UNVERIFIED.md`, item 11). Locally a fresh clone runs `node scripts/engine-types.mjs --install` first, which copies the vendored snapshot there, or one such session; a headless `-p` run does not write it. CI instead type-checks against the `vendor/engine-types/` snapshot (see `.claude/rules/docs-site.md`) |
| `node scripts/guard-break.mjs` | Removes each gate, guard and client safety check in turn and requires the suite to fail every time. Restores files after each run. `--stale-only` runs no tests and only checks that every mutant's text still appears in its file |
| `node scripts/doc-parity.mjs` | Fails when the README differs from the code: log lines, gate, guard and client reasons, quoted numbers, the model default (`plugin.json`, `handle.ts`, Settings), the eval script flags and the eval bars. It is a parity module listed in `PARITY` in `tools/ci/check.mjs`, so the docs check below also runs it. `--root <dir>` checks another checkout |
| `tools/test/node_modules/.bin/biome ci --error-on-warnings .` | Style and lint (`biome.json`). Install once with `npm ci --ignore-scripts --prefix tools/test`. `biome check --write` fixes what it can, but run `node scripts/guard-break.mjs --stale-only` after, because `guard-break.mjs` matches source lines verbatim |
| `node scripts/node-tests.mjs --coverage` | Reruns `tests/*.test.ts` under `node --test` through `scripts/lib/node-loader.mjs` and `scripts/lib/testing-shim.mjs`, and fails under the coverage bars in the script. `claude plugin test .` stays the authority for pass or fail. The shim holds only the matchers the suite uses, so a new matcher needs adding there |
| `node scripts/node-tests.mjs --fuzz` | Runs the fast-check properties in `fuzz/*.fuzz.ts`. The suffix keeps them out of `claude plugin test` |
| `node scripts/release-sbom.mjs <tarball> <version>` | Writes the CycloneDX SBOM that `release.yml` attests and attaches |
| `node evals/run.mjs --gate-only` | Offline: checks which eval prompts the gate would send |
| `node tools/ci/check.mjs` | The docs check, which replaced the docs kit's `--check` when the site was retired (tracker: M3L-298). Writes nothing and fails on any `scripts/doc-parity.mjs` drift, a broken relative link or anchor, italics, an open code fence, more than two alerts in a row, or a `design/SHA256SUMS` mismatch. It lives in `tools/ci/` for the same `bin/` reason as the metadata check |
| `node --test tools/ci/check.test.mjs` | The tests of that check. They run under `node --test`, not `claude plugin test .`, because the engine's test runner refuses a `node:` import |
| `cd design && shasum -a 256 -c SHA256SUMS` | Fails if anything under `design/source/` or `design/tokens.css` was edited. Update with `bin/sync-design.sh vX.Y.Z .` from an `m3l-design` checkout |
| `node evals/run.mjs` | Live eval with `ANTHROPIC_API_KEY` set for that one command (see README "Evaluation"). Writes `evals/results.md` |

Scripts need the Node version in `.node-version`; `node --test` on `.ts` relies on its type stripping.

Local testing: there is no `marketplace.json` here; the plugin is listed in the `monte3l/m3l-plugins` catalog. Install it with `claude plugin marketplace add monte3l/m3l-plugins` then `claude plugin install m3l-prompt-optimizer@monte3l --scope local`, and load the checkout with `claude --plugin-dir .`; edits apply after `/reload-plugins`. The `--plugin-dir` copy replaces the installed one for the session.

The `m3l-*` plugins from the `monte3l` marketplace, this one included, stay out of `.claude/settings.json`: each contributor who wants one runs `claude plugin install <name>@monte3l --scope local`, which enables it in the uncommitted `.claude/settings.local.json` for that clone only. `enabledPlugins` there lists `claude-plugins-official` plugins only.

## Claude Code automations in this folder

- **`/add-safety-check`** (`.claude/skills/add-safety-check/`): the workflow for a new or reworded gate, guard or client check, with its test, mutant and README rows. It rarely triggers on its own, so invoke it by name. `evals/check-run.mjs` in that folder grades a run's worktree with the repo's own checks.
- **`/run-checks`** (`.claude/skills/run-checks/`): runs the `verify.yml` steps plus `tsc -p .` and reports one table. User-invoked only.
- **`invariant-reviewer`** (`.claude/agents/`): a read-only reviewer for the invariants in this file. Run it on a diff before opening a PR.
- **Hooks** (`.claude/settings.json`): a pre-edit hook refuses edits to `design/source/`, `design/tokens.css` and `.claude-plugin/types/`, a post-edit hook runs `guard-break.mjs --stale-only`, and the org guards cover secrets (file edits and Bash), DCO sign-off, backgrounding, unsigned pushes, shell portability and edits in a main checkout (`guard-shared-checkout.mjs`). m3l-groundwork's `--update` refreshes the secret, background, push and portability guards; the `monte3l/.github` template sync refreshes the sign-off and checkout guards. The per-file list is `.claude/rules/harness.md`, which loads when you work under `.claude/`.
- **Git skills** (retargeted from the baseline, so read them before trusting a detail): `.claude/skills/writing-commits/` (Conventional Commits with `git commit -s`, because the DCO lane needs `Signed-off-by`), `.claude/skills/creating-prs/` (the `verify.yml` steps plus `tsc -p .`, then the PR template, then a hand-off with no auto-merge) and `.claude/skills/triaging-ci/` (maps a red run to the `verify.yml` lanes).
- **Guidance skills**: `.claude/skills/harness-guidance/` and `.claude/skills/typescript-guidance/` check this setup against current Anthropic and TypeScript guidance, tracked in `docs/research/harness-refresh.md` and `docs/research/typescript-refresh.md`. The GitHub skills `.claude/skills/reviewing-dependabot-prs/`, `.claude/skills/triaging-scan-alerts/` and `.claude/skills/watching-pr-checks/` use the `gh` CLI. `.github/workflows/scorecard.yml` needs a public repository or `publish_results: false`.

## Architecture

The flow per prompt, the per-file table and the constraints that are not
obvious from one file are in `.claude/rules/architecture.md`. It loads when you
read or edit a file under `hooks/`, `scripts/`, `tests/`, `fuzz/`, `evals/`,
`.github/workflows/` or `.claude-plugin/`; read it first for any other change
to the mod's behaviour.

## Docs and style

- The repository follows **m3l-design** at the vendored tier (see
  `design/README.md`): never hand-edit `design/source/`, and put local
  divergence in `design/local/` (CSS there may use `var(--…)` tokens only). Bold, never italics; GitHub alerts matched to severity,
  at most two in a row; plain direct sentences; tables for tabular data.
- When behaviour changes, update the README tables (gate, guard, log lines) and,
  if a host behaviour is newly confirmed or open, `UNVERIFIED.md`.

## Docs

The project publishes no docs site: GitHub renders the Markdown. The docs
check, the parity module and the `vendor/engine-types/` snapshot are in
`.claude/rules/docs-site.md`. It loads when you read or edit a Markdown file,
`design/` or `vendor/engine-types/`.

## Rules

Path-scoped rules in `.claude/rules/` load when you read or edit a matching file.

| Rule | Loads for | Holds |
| --- | --- | --- |
| `.claude/rules/architecture.md` | `hooks/`, `scripts/`, `tests/`, `fuzz/`, `evals/`, `.github/workflows/`, `.claude-plugin/` | The pipeline, the per-file table and the cross-file constraints |
| `.claude/rules/docs-site.md` | Markdown files, `design/`, `vendor/engine-types/`, `tools/ci/check.mjs` | The docs check, parity and the type snapshot |
| `.claude/rules/tests.md` | `tests/`, `fuzz/`, `scripts/node-tests.mjs`, `scripts/lib/` | How the suite runs here, the org's test-quality list, and how this repo meets the sandbox rules |
| `.claude/rules/sandbox-tests.md` | Always (no `paths`) | The org's three sandbox test rules. The `monte3l/.github` template sync keeps it the same in every repository, so change the starter, not this copy |
| `.claude/rules/harness.md` | `.claude/` | The per-file hook list and where each synced file comes from |
