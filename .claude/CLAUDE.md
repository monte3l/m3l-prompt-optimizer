# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**This file lives in `.claude/`, not the repository root.** The repository root is the plugin root, and `claude plugin validate --strict .` fails on a `CLAUDE.md` there.

## What this is

A Claude Code mod (plugin) that rewrites prompts the user types, using Claude
Haiku 5.5 and Anthropic's prompt-engineering guidance. The mod has no
package.json, no npm install and no build (only CI has npm packages, under
`tools/ci`, `tools/test` and `tools/deploy`): the Claude Code engine loads the TypeScript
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
| `tsc -p .` | Type-checks. `tsconfig.json` extends `.claude-plugin/types/tsconfig.json`, which is gitignored and written by the engine when an interactive `claude --plugin-dir .` session loads this folder (`UNVERIFIED.md`, item 11). A fresh clone must run one first; a headless `-p` run does not write it |
| `node scripts/guard-break.mjs` | Removes each gate, guard and client safety check in turn and requires the suite to fail every time. Restores files after each run. `--stale-only` runs no tests and only checks that every mutant's text still appears in its file |
| `node scripts/doc-parity.mjs` | Fails when the README differs from the code: log lines, gate, guard and client reasons, quoted numbers, the model default (`plugin.json`, `handle.ts`, Settings), the eval script flags and the eval bars. It is a docs-kit parity module, so the docs check below also runs it. `--root <dir>` checks another checkout |
| `tools/test/node_modules/.bin/biome ci --error-on-warnings .` | Style and lint (`biome.json`). Install once with `npm ci --ignore-scripts --prefix tools/test`. `biome check --write` fixes what it can, but run `node scripts/guard-break.mjs --stale-only` after, because `guard-break.mjs` matches source lines verbatim |
| `node scripts/node-tests.mjs --coverage` | Reruns `tests/*.test.ts` under `node --test` through `scripts/lib/node-loader.mjs` and `scripts/lib/testing-shim.mjs`, and fails under the coverage bars in the script. `claude plugin test .` stays the authority for pass or fail. The shim holds only the matchers the suite uses, so a new matcher needs adding there |
| `node scripts/node-tests.mjs --fuzz` | Runs the fast-check properties in `fuzz/*.fuzz.ts`. The suffix keeps them out of `claude plugin test` |
| `node scripts/release-sbom.mjs <tarball> <version>` | Writes the CycloneDX SBOM that `release.yml` attests and attaches |
| `node evals/run.mjs --gate-only` | Offline: checks which eval prompts the gate would send |
| `node design/source/docs-kit/build.mjs --check` | Builds nothing to disk and fails on a broken link or anchor, italics, an unsupported Markdown construct, more than two alerts in a row, a tracked `.md` that is neither a page nor excluded, a `design/SHA256SUMS` mismatch, a literal in `design/local/*.css`, a plugin `homepage` that is not the site URL, or any `scripts/doc-parity.mjs` drift. `--out <dir>` writes the site |
| `cd design && shasum -a 256 -c SHA256SUMS` | Fails if anything under `design/source/` or `design/tokens.css` was edited. Update with `bin/sync-design.sh vX.Y.Z .` from an `m3l-design` checkout |
| `node evals/run.mjs` | Live eval with `ANTHROPIC_API_KEY` set for that one command (see README "Evaluation"). Writes `evals/results.md` |

Scripts need the Node version in `.node-version` (24); `node --test` on `.ts` relies on its type stripping.

Local testing: there is no `marketplace.json` here; the plugin is listed in the `monte3l/m3l-plugins` catalog. Install it with `claude plugin marketplace add monte3l/m3l-plugins` then `claude plugin install m3l-prompt-optimizer@monte3l --scope user`, and load the checkout with `claude --plugin-dir .`; edits apply after `/reload-plugins`. The `--plugin-dir` copy replaces the installed one for the session.

## Claude Code automations in this folder

- **`/add-safety-check`** (`.claude/skills/add-safety-check/`): the workflow for a new or reworded gate, guard or client check, with its test, mutant and README rows. It rarely triggers on its own, so invoke it by name. `evals/check-run.mjs` in that folder grades a run's worktree with the repo's own checks.
- **`/run-checks`** (`.claude/skills/run-checks/`): runs the `verify.yml` steps plus `tsc -p .` and reports one table. User-invoked only.
- **`invariant-reviewer`** (`.claude/agents/`): a read-only reviewer for the invariants in this file. Run it on a diff before opening a PR.
- **Hooks** (`.claude/settings.json`): a pre-edit hook (`.claude/hooks/block-generated-edit.mjs`) refuses edits to `design/source/`, `design/tokens.css` and `.claude-plugin/types/`, and a post-edit hook runs `guard-break.mjs --stale-only`. Added by `/customize`: `.claude/hooks/guard-js-extension.mjs` (relative imports in `.ts` need a `.js` specifier), `.claude/hooks/guard-secret-writes.mjs` (no `.env` writes or literal secrets, also in a notebook edit) and `.claude/hooks/guard-double-background.mjs`, which are verbatim org starters from `monte3l/.github` (`blueprint/files/`; Biome skips them so template sync can refresh them, and both fail closed on a payload they cannot read), `.claude/hooks/guard-readonly-bash.mjs` (limits read-only subagents such as `invariant-reviewer` to non-mutating Bash; its roster is `.claude/hooks/lib/agent-roster.mjs`, empty because the repo has no writer agents), the compaction handoff pair `.claude/hooks/write-compact-handoff.mjs` and `.claude/hooks/reinject-compact-handoff.mjs` (they write `tmp/`, which is gitignored), and the statusline scripts `.claude/hooks/statusline.mjs` and `.claude/hooks/statusline-layout.mjs` (the m3l-design colors come from `env.GROUNDWORK_STATUSLINE_THEME` in `.claude/settings.json`) and the `subagent-rows` mod in `.claude/skills/subagent-rows/`, which replaces the deprecated `subagentStatusLine` key.
- **Git skills** (retargeted from the baseline, so read them before trusting a detail): `.claude/skills/writing-commits/` (Conventional Commits with `git commit -s`, because the DCO lane needs `Signed-off-by`), `.claude/skills/creating-prs/` (the `verify.yml` steps plus `tsc -p .`, then the PR template, then a hand-off with no auto-merge) and `.claude/skills/triaging-ci/` (maps a red run to the `verify.yml` lanes).
- **Guidance skills**: `.claude/skills/harness-guidance/` and `.claude/skills/typescript-guidance/` check this setup against current Anthropic and TypeScript guidance, tracked in `docs/research/harness-refresh.md` and `docs/research/typescript-refresh.md`. The GitHub skills `.claude/skills/reviewing-dependabot-prs/`, `.claude/skills/triaging-scan-alerts/` and `.claude/skills/watching-pr-checks/` use the `gh` CLI. `.github/workflows/scorecard.yml` needs a public repository or `publish_results: false`.

## Architecture

The flow per prompt is **gate → client → parse → guard**, and every failure
path sends the original text unchanged (fail open).

| File | Role |
| --- | --- |
| `hooks/hooks.json` | Points the engine at `register.ts` |
| `hooks/register.ts` | The only file that touches `$` (the host API). Adapts `$.http`, `$.clock` and `$.ui` into plain `Deps`/`Ui` objects and wraps the handler in a fail-open `.catch` |
| `hooks/handle.ts` | `refine()`: runs the pipeline, owns the session latch (`ctx.isLatched`) and writes the debug-log lines |
| `hooks/gate.ts` | `shouldRewrite()`: pure checks, in order: enabled, key, latch, origin, `\raw` (on the untrimmed text), `/` `!` `#` prefixes, paste, size |
| `hooks/client.ts` | Messages API call with a 6.5 s total deadline, at most one retry, and classification into reply / skip / latch |
| `hooks/guard.ts` | `parseResponse()` accepts only `<unchanged/>` or one `<rewrite>` block; `acceptRewrite()` holds the rewrite to hard limits (placeholders, mentions, code spans, paths, question shape, length, command prefix) |
| `hooks/system-prompt.ts` | The rewriter's system prompt |
| `docs.config.mjs` | The docs site's pages, navigation, exclusions and parity modules. The builder is the docs kit in `design/source/docs-kit/`, vendored from m3l-design |
| `scripts/doc-parity.mjs`, `scripts/lib/parity-checks.ts` | The README-against-code checks, run by the docs check; the helpers are pure and tested in `tests/parity-checks.test.ts` |
| `design/` | Vendored m3l-design (`source/`, never hand-edited, including the docs kit), the vendored `tokens.css`, and `local/` (create it when needed) for overrides of the kit's page shell |
| `.github/workflows/docs.yml` | Deploys the site to Cloudflare Workers Static Assets at prompt-optimizer.monte3l.com on every push to `main`, then a `smoke` job compares the live site with the build |
| `.github/workflows/docs-live.yml` | Daily: rebuilds the site from `main` and compares it with the live site, and compares the plugin manifest's description and homepage with the GitHub repository (keywords too, if the manifest ever gains them) |
| `.github/workflows/verify.yml` | The required `verify` check: lanes `checks` (offline), `plugin` (the only one that installs Claude Code), `quality` (Biome, coverage and the property tests, installed from `tools/test` with scripts disabled) and `dco`, rolled into one fail-closed `verify` job, the same shape as m3l-groundwork's `ci.yml` |
| `.github/workflows/commit-lint.yml`, `gitleaks.yml`, `dependency-review.yml` | PR checks outside `verify`: `Commit lint` (PR title and every non-merge commit must be a Conventional Commit) and `Gitleaks` are required by the `main` ruleset; Dependency Review fails on high-severity or disallowed-license dependency changes |
| `.github/workflows/release.yml` | Calls the org's shared `release-prepare.yml` and `release-publish.yml`. Between them an `assets` job builds the `git archive` tarball, writes its CycloneDX SBOM with `scripts/release-sbom.mjs`, attests both and attaches them with the provenance bundle to the draft, because immutable releases lock assets at publish. `finalize` grants `contents: write` only |
| `fuzz/*.fuzz.ts`, `scripts/node-tests.mjs`, `scripts/lib/` | fast-check properties and the `node --test` runner, with the loader and the matcher shim that stand in for the engine's `claude-code/testing`. `scripts/lib/sbom.ts` holds the pure SBOM builder, tested in `tests/sbom.test.ts` |
| `.github/workflows/environments.yml` | Weekly cleanup of stale GitHub Deployments and Environments. The policy is `.github/environments.json` (`docs-cloudflare` and `env-janitor`); the planner lives in m3l-groundwork and is checked out at a pinned commit. Copied from the org's `workflow-templates/` |
| `.github/workflows/reuse.yml`, `workflow-lint.yml` | `reuse lint` against `REUSE.toml`, and actionlint plus zizmor on any change to a workflow. Copied from the org's `workflow-templates/` |
| `.github/workflows/labeler.yml`, `.github/labeler.yml` | Labels each pull request by the paths it changes (`area:ci`, `area:docs`, `area:design`, `area:harness` from the org blueprint; `area:hooks`, `area:plugin`, `area:evals` for this repo). Labels only, never a required check. The labels already exist on GitHub; a new rule needs its label created first. Copied from the org's `workflow-templates/` |

Constraints that are not obvious from one file:

- **Keep every `$` call in `register.ts`.** `claude plugin validate` follows `$`
  only within one file. Everything else is a plain module tested directly with
  fakes (see the `fake()` helper in `tests/handle.test.ts`).
- **Imports use `./x.js` specifiers for `.ts` files.** The engine resolves them;
  `evals/harness.mjs` installs a Node resolve hook to do the same (`evals/run.mjs` imports it).
- **`scripts/guard-break.mjs` matches source lines verbatim.** Its `MUTANTS`
  table holds exact strings from `gate.ts`, `guard.ts`, `client.ts`,
  `handle.ts` and `register.ts`. Rewording one of those lines makes the mutant
  report `STALE`; update the table in the same change. A new safety check
  should get a new mutant and a test that kills it.
- **Log lines never contain prompt text or the key.** They carry an outcome, a
  reason or counts and, once a call was made, the request id. A `key rejected`
  line also gives the stored key's shape (prefix check, length, whitespace),
  never the key. `gate skipped` has no request id. The README's "Reading the debug log"
  table documents each line shape, and users grep for those exact prefixes, so
  keep them in sync; `scripts/doc-parity.mjs` checks the prefixes and reasons.
- **The system prompt is tested for its own style.** `tests/system-prompt.test.ts`
  rejects all-caps words, `!`, and negative phrasing ("never", "do not",
  "avoid", ...), and checks for specific phrases and examples. `evals/run.mjs`
  refuses to run if an eval prompt appears verbatim as a system-prompt example.
- **Releases are driven by commit messages.** `fix:` is a patch, `feat:` a minor
  and `!` a major (release-please). Merge with a merge commit, never a squash.
  The release PR owns `version` in `.claude-plugin/plugin.json` and
  `CHANGELOG.md`, so do not hand-edit them. Before merging the release PR, run
  `node evals/run.mjs --rewrites 3` and commit `evals/results.md`
  (CONTRIBUTING.md, "Releases").
- **Latch vs skip.** A spend limit, empty balance or rejected key (401/402/403)
  latches the mod off for the session with one toast. Rate limits, overload,
  network errors and timeouts skip only that prompt.

## Docs and style

- The repository follows **m3l-design** at the vendored tier (see
  `design/README.md`): never hand-edit `design/source/`, and put local
  divergence in `design/local/` (CSS there may use `var(--…)` tokens only). Bold, never italics; GitHub alerts matched to severity,
  at most two in a row; plain direct sentences; tables for tabular data.
- When behaviour changes, update the README tables (gate, guard, log lines) and,
  if a host behaviour is newly confirmed or open, `UNVERIFIED.md`.

## Docs site

- The docs kit (`design/source/docs-kit/`, vendored, never hand-edited) renders a
  limited Markdown subset: headings to h3, tables, fenced code, lists,
  blockquotes, GitHub alerts and footnotes. An h4 or deeper heading, an unclosed
  code fence or a stray HTML comment marker throws; raw HTML is escaped and
  printed as literal text. Fix the source page, never the kit.
- A page is on the site only if it is in `docs.config.mjs` `pages`. Every tracked
  `.md` file must be a page or match an `exclude` entry with a reason, and a
  stale entry in either list fails the check. A new `.md` file needs one or the other.
- `docs.config.mjs` `parity` lists `scripts/doc-parity.mjs`. Add a README-against-code
  check there, not as a separate workflow step. Do not reword source lines to
  satisfy it: `scripts/guard-break.mjs` matches them verbatim, so fix the README.
- The plugin manifest's `homepage` must equal `siteUrl`; `docs-live.yml` also
  compares the manifest's description with the GitHub repository.
- The site is deployed by `docs.yml` with a Cloudflare API token held in the
  `docs-cloudflare` environment. The Cloudflare setup is the runbook
  `blueprint/docs-site.md` in the org `.github` repository.
- `verify.yml` runs `tsc -p .` in the `quality` lane against `vendor/engine-types/`,
  a snapshot of the types an interactive `claude --plugin-dir .` session writes
  (a headless run does not, `UNVERIFIED.md`, and no command writes them). A Claude
  Code bump in `tools/ci/package.json` leaves the snapshot behind: `--check` then
  warns and passes, and fails only on a snapshot newer than the pin. The
  `SessionEnd` hook in `.claude/settings.json` runs `--refresh-if-newer`, so the
  next interactive `claude --plugin-dir .` session on a version up to the pin
  refreshes it; commit the change.
