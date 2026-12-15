---
name: run-checks
description: Run the repo's full verification locally in the same order as the required `verify` CI check, plus the `tsc -p .` type-check, and report one pass/fail table. Use when the user types /run-checks or asks to run everything CI runs before opening a PR.
disable-model-invocation: true
---

# Verify

Run every step below from the repository root, in this order, and keep going after a failure so the table is complete. The first seven mirror `.github/workflows/verify.yml`. The eighth also runs in the `quality` lane, but locally `tsc` needs the types in `.claude-plugin/types/`, which the engine writes when the mod is installed from a checkout.

| # | Step | Command |
| --- | --- | --- |
| 1 | Design tokens match their source | `cd design && shasum -a 256 -c SHA256SUMS` |
| 2 | The README against the code (`scripts/doc-parity.mjs` runs inside it), Markdown links, anchors and style, and the design copy | `node tools/ci/check.mjs` |
| 3 | Tests of that check | `node --test tools/ci/check.test.mjs` |
| 4 | Eval gate | `node evals/run.mjs --gate-only` |
| 5 | Manifest, hook shape and `$` calls | `claude plugin validate --strict .` |
| 6 | Unit tests | `claude plugin test .` |
| 7 | Every guard break fails a test | `node scripts/guard-break.mjs` |
| 8 | Type-check | `tsc -p .` |

## Notes

- **Step 7 runs the suite once per mutant**, so it is the slow step. It edits source files and restores them afterwards. If it is interrupted, run `git status` and `git diff hooks/` to confirm nothing was left mutated, and restore any file that was.
- **Step 8 needs `.claude-plugin/types/tsconfig.json`**, which is gitignored. If it is missing, report the step as `SKIPPED` with the reason "types not installed", and run `node scripts/engine-types.mjs --install` (copies the vendored snapshot) or tell the user to run an interactive `claude --plugin-dir .` session once, which writes them (`UNVERIFIED.md`, item 11). A headless `-p` run does not. Do not report it as passed.
- **Never run `node evals/run.mjs` without `--gate-only`.** The live eval needs `ANTHROPIC_API_KEY` and spends money, so CI deliberately never runs it.

## Report

Finish with one table: step, command, result (`PASS`, `FAIL` or `SKIPPED`). For each failure, add a line with the first relevant error text and the file it points at. State the overall result plainly: all passed, or which steps failed. Do not fix failures unless the user asks.
