---
name: run-checks
description: Run the repo's full verification locally, the same checks as the `checks`, `plugin` and `quality` lanes of the required `verify` CI check, and report one pass/fail table. Use when the user types /run-checks or asks to run everything CI runs before opening a PR.
disable-model-invocation: true
---

# Verify

Run every step below from the repository root, in this order, and keep going after a failure so the table is complete. The steps mirror three lanes of `.github/workflows/verify.yml`. The other lanes need no step here: `node-lts-1` and `node-lts-2` repeat steps 2, 4, 10 and 11 on Node 24 and Node 22, and `dco` checks each commit's sign-off.

First install what steps 9 to 14 need, if `tools/test/node_modules` or `tools/sign-in/node_modules` is missing. In the sandbox add `--cache "$TMPDIR/npm-cache"`:

```bash
npm ci --ignore-scripts --prefix tools/test
npm ci --ignore-scripts --prefix tools/sign-in
```

| # | Lane | Step | Command |
| --- | --- | --- | --- |
| 1 | `checks` | Design tokens match their source | `(cd design && shasum -a 256 -c SHA256SUMS)` |
| 2 | `checks` | The README against the code (`scripts/doc-parity.mjs` runs inside it), Markdown links, anchors and style, and the design copy | `node tools/ci/check.mjs` |
| 3 | `checks` | Tests of that check | `node --test tools/ci/check.test.mjs` |
| 4 | `checks` | Eval gate | `node evals/run.mjs --gate-only` |
| 5 | `plugin` | Manifest, hook shape and `$` calls | `claude plugin validate --strict .` |
| 6 | `plugin` | Plugin metadata equals the GitHub repository's | `node tools/ci/check-plugin-metadata.mjs --repo monte3l/m3l-prompt-optimizer` |
| 7 | `plugin` | Unit tests | `claude plugin test .` |
| 8 | `plugin` | Every guard break fails a test | `node scripts/guard-break.mjs` |
| 9 | `quality` | Style and lint | `tools/test/node_modules/.bin/biome ci --error-on-warnings .` |
| 10 | `quality` | Coverage bars | `node scripts/node-tests.mjs --coverage` |
| 11 | `quality` | Property tests | `node scripts/node-tests.mjs --fuzz` |
| 12 | `quality` | Live eval sign-in, offline | `node --test tools/sign-in/sign-in.test.mjs` |
| 13 | `quality` | Engine types snapshot | `node scripts/engine-types.mjs --check` |
| 14 | `quality` | Type-check | `tools/test/node_modules/.bin/tsc -p .` |

## Notes

- **Step 5 can fail in the sandbox** on its placeholder `.mcp.json` (`MCP_FILE_UNREAD`), which is not a tracked file. Then validate a clean `git archive` export of the commit and say so in the table.
- **Step 6 needs `gh` signed in**, which the macOS sandbox hides. If it cannot sign in, report `SKIPPED` and read the `Plugin` lane in CI.
- **Step 8 runs the suite once per mutant**, so it is the slow step. It edits source files and restores them afterwards. If it is interrupted, run `git status` and `git diff hooks/` to confirm nothing was left mutated, and restore any file that was.
- **Step 13 only warns** when the snapshot is older than the Claude Code version pinned in `tools/ci/`. That is a pass.
- **Step 14 needs `.claude-plugin/types/tsconfig.json`**, which is gitignored. If it is missing, run `node scripts/engine-types.mjs --install`, which copies the vendored snapshot, as CI does. An interactive `claude --plugin-dir .` session writes it too, but a headless `-p` run does not (`UNVERIFIED.md`, item 11).
- **Never run `node evals/run.mjs` without `--gate-only`.** The live eval calls the paid API, so `verify` never runs it.

## Report

Finish with one table: step, command, result (`PASS`, `FAIL` or `SKIPPED`). For each failure, add a line with the first relevant error text and the file it points at. State the overall result plainly: all passed, or which steps failed. Do not fix failures unless the user asks.
