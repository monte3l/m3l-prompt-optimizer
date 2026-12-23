# CLAUDE.md

<!-- The sections follow blueprint/claude-md-reference.md in monte3l/.github, which says when each
one earns its lines. Claude Code strips these comments, so they cost no context. -->

m3l-prompt-optimizer is a Claude Code mod (plugin) that rewrites the prompts a user types, with Claude
Haiku 5.5 and Anthropic's prompt-engineering guidance. Every failure path sends the original text
unchanged.

The README is the user-facing spec. `UNVERIFIED.md` records which host behaviours live probes
confirmed, and `docs/research-notes.md` traces each system-prompt rule to its source.

## Tech stack

- The Claude Code engine loads the TypeScript in `hooks/` directly and supplies the `claude-code` and
  `claude-code/testing` modules. There is no root `package.json`, no install and no build.
- Only the checks and `eval.yml` use npm packages: Claude Code in `tools/ci/`, Biome, fast-check and
  TypeScript in `tools/test/`, and the Anthropic SDK in `tools/sign-in/`.
- Scripts need the Node version in `.node-version`, because they run `.ts` files through Node's type
  stripping. CI also runs the two older LTS lines.

## Environment setup

```bash
npm ci --ignore-scripts --prefix tools/test   # Biome, fast-check and tsc. In the sandbox add --cache "$TMPDIR/npm-cache"
node scripts/engine-types.mjs --install       # the vendored engine types, which tsc needs
```

The second command copies `vendor/engine-types/` to the gitignored `.claude-plugin/types/`. An
interactive `claude --plugin-dir .` session writes that folder too, but a headless `-p` run does not
(`UNVERIFIED.md`, item 11).

To try the mod, load the checkout with `claude --plugin-dir .`. Edits apply after `/reload-plugins`, and
the copy replaces an installed one for that session. There is no `marketplace.json` here: the plugin is
listed in the `monte3l/m3l-plugins` catalog, so an installed copy comes from
`claude plugin marketplace add monte3l/m3l-plugins`, then
`claude plugin install m3l-prompt-optimizer@monte3l --scope local`.

`enabledPlugins` in `.claude/settings.json` lists `claude-plugins-official` plugins only. The `m3l-*`
plugins from the `monte3l` marketplace, this one included, stay out of it: each contributor who wants
one runs `claude plugin install <name>@monte3l --scope local`, which enables it in the uncommitted
`.claude/settings.local.json` for that clone only.

## Commands

There is no single check command. The first table is the full check, in order. Run all of it before a
pull request, and all of it must pass.

| Check | Command |
| --- | --- |
| Design copy is unedited | `(cd design && shasum -a 256 -c SHA256SUMS)` |
| Docs | `node tools/ci/check.mjs`: `scripts/doc-parity.mjs`, relative links and anchors, italics, open code fences, alert runs, and the design copy. It writes nothing |
| Tests of the docs check | `node --test tools/ci/check.test.mjs`. Not `claude plugin test .`, because the engine's runner refuses a `node:` import |
| Eval gate, offline | `node evals/run.mjs --gate-only`: which eval prompts the gate would send |
| Manifest, hook shape and `$` calls | `claude plugin validate --strict .` |
| Plugin metadata | `node tools/ci/check-plugin-metadata.mjs --repo monte3l/m3l-prompt-optimizer`. Needs `gh` signed in, which the macOS sandbox hides: there, read the `Plugin` lane in CI instead |
| Unit tests | `claude plugin test .` |
| Mutants | `node scripts/guard-break.mjs`: removes each gate, guard and client check in turn, and the suite must fail every time |
| Style and lint | `tools/test/node_modules/.bin/biome ci --error-on-warnings .` |
| Coverage | `node scripts/node-tests.mjs --coverage`: the same suite under `node --test`, with the bars in that script |
| Property tests | `node scripts/node-tests.mjs --fuzz`: the fast-check properties in `fuzz/*.fuzz.ts` |
| Live eval sign-in | `node --test tools/sign-in/sign-in.test.mjs`, after `npm ci --ignore-scripts --prefix tools/sign-in`. Offline, with made-up tokens |
| Engine types snapshot | `node scripts/engine-types.mjs --check`. A snapshot older than the pin only warns |
| Types | `tools/test/node_modules/.bin/tsc -p .` |

| Other command | When |
| --- | --- |
| `claude plugin test <folder>` | One test file: there is no single-test filter, so point it at a scratch folder that holds only that test. The whole suite is fast |
| `node scripts/guard-break.mjs --stale-only` | After a reworded line in `hooks/`. It runs no tests, and checks that every mutant's text still appears in its file |
| `node scripts/doc-parity.mjs` | Only the README-against-code checks: log lines, reasons, quoted numbers, the model default, the eval flags and the eval bars. `--root <dir>` checks another checkout |
| `tools/test/node_modules/.bin/biome check --write` | Fixes what Biome can. Run the `--stale-only` command after it |
| `node evals/run.mjs` | The live eval, which writes `evals/results.md`. It spends money, so get approval for the cost first. On your machine it needs `ANTHROPIC_API_KEY`, set for that one command (README, "Evaluation"); `eval.yml` signs in without a key |
| `node scripts/release-sbom.mjs <tarball> <version>` | Writes the CycloneDX SBOM. `release.yml` runs it |

`/run-checks` runs most of the full check and reports one table. Only a user can start it, so suggest it
by name.

## Conventions

- **The repository root is the plugin root.** A `CLAUDE.md` there fails
  `claude plugin validate --strict .`, so this file lives in `.claude/`. A root `bin/` would go on the
  `PATH` of every user's Bash tool, so CI scripts live in `tools/ci/`.
- **Keep every `$` (host API) call in `hooks/register.ts`**, because `claude plugin validate` follows `$`
  only within one file. The other constraints on the mod's behaviour are in
  `.claude/rules/architecture.md`: read it before you plan or document a change to that behaviour.
- **Use `/add-safety-check` for a new or reworded gate, guard or client check.** It keeps the test, the
  mutant and the README rows in step, and it rarely triggers on its own. `evals/check-run.mjs` in its
  folder grades a run's worktree.
- **`scripts/guard-break.mjs` matches source lines verbatim.** When you reword one, update its `MUTANTS`
  table in the same change.
- When behaviour changes, update the README tables (gate, guard, log lines) and, if a host behaviour is
  newly confirmed or open, `UNVERIFIED.md`.
- The plugin's `description` equals the GitHub description, and its `keywords`, if set, equal the topics.
  Change GitHub first (`gh repo edit`), then `.claude-plugin/plugin.json`, because the metadata check
  reads the live repository.
- `tools/ci/check-plugin-metadata.mjs` is the org's verbatim starter, so change it in `monte3l/.github`.
  Biome does not lint `tools/`.
- Markdown follows m3l-design: bold, never italics, GitHub alerts matched to severity and at most two in
  a row, plain direct sentences, tables for tabular data. GitHub renders the docs, and there is no docs
  site.
- **Never hand-edit `design/source/`, `design/tokens.css` or `design/SHA256SUMS`.** They are a verbatim
  copy of m3l-design at the vendored tier. Update them with `bin/sync-design.sh vX.Y.Z .` from an
  `m3l-design` checkout. Local divergence goes in `design/local/`, where CSS uses `var(--…)` tokens only.
- Never hand-edit `.claude-plugin/types/`, because the engine writes it.

## Testing

- `claude plugin test .` decides pass or fail. Tests are offline and free: they use a fake `fetch`, and
  never start a live eval.
- The coverage run replaces `claude-code/testing` with `scripts/lib/testing-shim.mjs`, which holds only
  the matchers the suite uses. Add a new matcher there in the same change.
- The `.fuzz.ts` suffix keeps the property tests out of `claude plugin test`.
- The sandbox rules in `.claude/rules/sandbox-tests.md` apply. The template sync keeps that file
  current, so change it in `monte3l/.github`, not here.

## Git workflow

- Work in a worktree off a freshly fetched `origin/main`. `.claude/hooks/guard-shared-checkout.mjs`
  blocks edits and commits in the main checkout.
- **Commit with `git commit -s`, signed, as a Conventional Commit.** A hook and the `dco` lane of
  `verify.yml` refuse a missing `Signed-off-by`, and the ruleset rejects unsigned commits.
  `commit-lint.yml` checks the pull request title and every non-merge commit subject on the branch.
- The merge queue squashes, so the pull request title becomes the commit release-please reads. Never
  hand-edit `version` in `.claude-plugin/plugin.json` or the release sections of `CHANGELOG.md`.
- Run the `invariant-reviewer` agent on the diff before you open a pull request.
- The git skills were retargeted from the org baseline, so check a detail against the code before you
  trust it.

## Security

- Never write a secret or an `.env` file. A hook refuses both, from the edit tools and from Bash.
- A log line never holds prompt text, rewrite text or the API key.
- Some hooks, a rule file and a skill are synced copies. `.claude/rules/harness.md` names the owner of each:
  change the source, because the next sync overwrites an edit here.

## Definition of done

- The full check under Commands passes. If a command cannot run, say which one and why.
- New behaviour has a test, and a bug fix has a regression test. A new safety check also has a mutant.

## Gotchas

<!-- Add a line here each time Claude gets something wrong twice: what it did, what is true.
Remove it when it is fixed. -->

- `guard-break.mjs` edits `hooks/` in place and restores it. If a run is interrupted, look at
  `git diff hooks/` before you go on.
