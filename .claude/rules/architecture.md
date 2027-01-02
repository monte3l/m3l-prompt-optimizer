---
paths:
  - "hooks/**"
  - "scripts/**"
  - "tests/**"
  - "fuzz/**"
  - "evals/**"
  - ".github/workflows/**"
  - ".claude-plugin/**"
---

# Architecture (`hooks/`, `scripts/`, `tests/`, `fuzz/`, `evals/`, workflows)

Moved out of `.claude/CLAUDE.md` word for word, so the per-file detail loads
only when you work on the mod's code, its scripts or its workflows.

The flow per prompt is **gate → client → parse → guard**, and every failure
path sends the original text unchanged (fail open).

| File | Role |
| --- | --- |
| `hooks/hooks.json` | Points the engine at `register.ts` |
| `hooks/register.ts` | The only file that touches `$` (the host API). Adapts `$.http`, `$.clock` and `$.ui` into plain `Deps`/`Ui` objects and wraps the handler in a fail-open `.catch` |
| `hooks/handle.ts` | `refine()`: runs the pipeline, owns the session latch (`ctx.isLatched`) and writes the debug-log lines |
| `hooks/gate.ts` | `shouldRewrite()`: pure checks, in order: enabled, key, latch, origin, command (`e.command`), `\raw` (on the untrimmed text), `/` `!` prefixes, paste, size |
| `hooks/client.ts` | Messages API call with a 6.5 s total deadline, at most one retry, and classification into reply / skip / latch |
| `hooks/guard.ts` | `parseResponse()` accepts only `<unchanged/>` or one `<rewrite>` block; `acceptRewrite()` holds the rewrite to hard limits (placeholders, mentions, code spans, paths, question shape, length, command prefix) |
| `hooks/system-prompt.ts` | The rewriter's system prompt |
| `tools/ci/check.mjs`, `tools/ci/lib/` | The docs check: runs the parity modules in `PARITY`, then checks the Markdown's links, anchors, emphasis, fences and alerts and the design copy's checksums. Tested in `tools/ci/check.test.mjs` under `node --test` |
| `scripts/doc-parity.mjs`, `scripts/lib/parity-checks.ts` | The README-against-code checks, run by the docs check; the helpers are pure and tested in `tests/parity-checks.test.ts` |
| `design/` | Vendored m3l-design (`source/`, never hand-edited, including the retired docs kit) and the vendored `tokens.css` |
| `.github/workflows/verify.yml` | The required `verify` check: lanes `checks` (offline), `plugin` (the only one that installs Claude Code), `quality` (Biome, coverage and the property tests, installed from `tools/test` with scripts disabled, and the test of the live eval's sign-in) and `dco`, rolled into one fail-closed `verify` job, the same shape as m3l-groundwork's `ci.yml` |
| `.github/workflows/commit-lint.yml`, `dependency-review.yml` | PR checks outside `verify`: `Commit lint` (PR title and every non-merge commit must be a Conventional Commit) and `Dependency Review` (fails on high-severity or disallowed-license dependency changes). The `main` ruleset requires both |
| `.github/workflows/secret-scan.yml`, `.betterleaks.toml` | `Secret scan`, run by Betterleaks and required by the `main` ruleset. The scanner's version and SHA-256 are pinned in the workflow and moved by hand. Copied from the org's `workflow-templates/` |
| `.github/workflows/release.yml` | Calls the org's shared `release-prepare.yml` and `release-publish.yml`. Between them an `assets` job proves the released commit is on `main`, builds the `git archive` tarball, writes its CycloneDX SBOM with `scripts/release-sbom.mjs`, attests both and attaches them with the provenance bundle to the draft, because immutable releases lock assets at publish. `finalize` grants `contents: write` only |
| `.github/workflows/release-queue.yml` | On each push to `main`, through the org's shared `cancel-waiting-releases.yml`, cancels the older `Release` runs still waiting for an approval at `Prepare`, never one past it. A file of its own, because a job in `release.yml` would wait in the same queue. Copied from the org's `workflow-templates/` |
| `fuzz/*.fuzz.ts`, `scripts/node-tests.mjs`, `scripts/lib/` | fast-check properties and the `node --test` runner, with the loader and the matcher shim that stand in for the engine's `claude-code/testing`. `scripts/lib/sbom.ts` holds the pure SBOM builder, tested in `tests/sbom.test.ts` |
| `.github/workflows/environments.yml` | Weekly cleanup of stale GitHub Deployments and Environments. The policy is `.github/environments.json` (`eval-live`, `env-janitor`, `release` and `slack-alerts`); the planner lives in m3l-groundwork and is checked out at a pinned commit. Copied from the org's `workflow-templates/` |
| `.github/workflows/reuse.yml`, `workflow-lint.yml` | `reuse lint` against `REUSE.toml`, and actionlint plus zizmor on any change to a workflow. Copied from the org's `workflow-templates/` |
| `.github/workflows/labeler.yml`, `.github/labeler.yml` | Labels each pull request by the paths it changes (`area:ci`, `area:docs`, `area:design`, `area:harness` from the org blueprint; `area:hooks`, `area:plugin`, `area:evals` for this repo). Labels only, never a required check. The labels already exist on GitHub; a new rule needs its label created first. Copied from the org's `workflow-templates/` |
| `.github/workflows/eval.yml` | Manual only: runs `node evals/run.mjs` on `main` and uploads `evals/results.md` as an artifact. It has no API key: it signs in with Workload Identity Federation through the variables of the `eval-live` environment. It spends money and commits nothing |
| `evals/sign-in.ts`, `tools/sign-in/` | That sign-in: the pure parts, tested in `tests/sign-in.test.ts`, and the pinned Anthropic SDK that exchanges and renews the token. `createSignIn` in `evals/harness.mjs` joins them, tested in `tools/sign-in/sign-in.test.mjs` under `node --test`. Only `run.mjs` uses it; the other eval scripts need a key |
| `.github/workflows/dependabot-automerge.yml`, `failure-notice.yml` | The first, through the org's shared workflow, approves a patch or minor Dependabot PR and turns on auto-merge (a major, or any update to a sensitive tool or folder, waits for a person). The second posts one Slack line when a workflow on `main` fails |
| `.github/workflows/scancode.yml`, `scorecard.yml` | ScanCode fails on license text `scancode-config.yml` does not list (in beta, so not required); OpenSSF Scorecard runs weekly and needs a public repository or `publish_results: false` |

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
  and `!` a major (release-please). A pull request lands through the merge
  queue, which squashes it, so its title becomes the commit release-please reads.
  The release PR owns `version` in `.claude-plugin/plugin.json` and
  `CHANGELOG.md`, so do not hand-edit them. Before merging the release PR, run
  `node evals/run.mjs --rewrites 3` and commit `evals/results.md`
  (CONTRIBUTING.md, "Releases").
- **Latch vs skip.** A spend limit, empty balance or rejected key (401/402/403)
  latches the mod off for the session with one toast. Rate limits, overload,
  network errors and timeouts skip only that prompt.
