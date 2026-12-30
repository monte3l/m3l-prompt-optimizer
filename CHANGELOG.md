# Changelog

Releases are tagged `m3l-prompt-optimizer--vX.Y.Z`. See "Releasing" in
[CONTRIBUTING.md](CONTRIBUTING.md).

## [1.2.1](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.2.0...m3l-prompt-optimizer--v1.2.1) (2026-12-30)


### Bug Fixes

* cancel a rewrite call that misses the deadline ([#207](https://github.com/monte3l/m3l-prompt-optimizer/issues/207)) ([a535a81](https://github.com/monte3l/m3l-prompt-optimizer/commit/a535a810e5a452b6f7b75e66b884cf91657c20e4))

## [1.2.0](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.1.6...m3l-prompt-optimizer--v1.2.0) (2026-12-16)


### Features

* **client:** treat a refusal as its own outcome and record the served model ([#167](https://github.com/monte3l/m3l-prompt-optimizer/issues/167)) ([1f25c95](https://github.com/monte3l/m3l-prompt-optimizer/commit/1f25c954de46247196a66b70064e1df0299c934f))
* **evals:** compare a guard change on the same rewriter reply ([#173](https://github.com/monte3l/m3l-prompt-optimizer/issues/173)) ([1025911](https://github.com/monte3l/m3l-prompt-optimizer/commit/1025911dc87591928d75831727cb7f2e5f3a5925))
* **evals:** measure the first streamed token of a rewrite ([#172](https://github.com/monte3l/m3l-prompt-optimizer/issues/172)) ([a7faf8a](https://github.com/monte3l/m3l-prompt-optimizer/commit/a7faf8a874ead6e6eea5ab43670b0f44bd582abc))
* **evals:** report results per language, restriction and length slice ([#165](https://github.com/monte3l/m3l-prompt-optimizer/issues/165)) ([bbf66f9](https://github.com/monte3l/m3l-prompt-optimizer/commit/bbf66f9588d0d115d3eef6b61da850d1369c04a4))
* **evals:** send the judge's calls as Message Batches ([#171](https://github.com/monte3l/m3l-prompt-optimizer/issues/171)) ([839d1bd](https://github.com/monte3l/m3l-prompt-optimizer/commit/839d1bd9b465e4a5a2c457ef7b397affb82b2e54))


### Bug Fixes

* **gate:** send Markdown heading prompts and skip marked slash commands ([#158](https://github.com/monte3l/m3l-prompt-optimizer/issues/158)) ([f531c7e](https://github.com/monte3l/m3l-prompt-optimizer/commit/f531c7e2210ff760aba7cd0c713697b1bd8c4d33))


### Performance Improvements

* **client:** mark the system prompt for the prompt cache ([#168](https://github.com/monte3l/m3l-prompt-optimizer/issues/168)) ([3d2fb43](https://github.com/monte3l/m3l-prompt-optimizer/commit/3d2fb430ed89dd8f9f580cc2097479924f0bfff7))

## [1.1.6](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.1.5...m3l-prompt-optimizer--v1.1.6) (2026-12-07)


### Bug Fixes

* **deps:** override ws to 8.23.0 or later in the deploy tools ([fa16ac2](https://github.com/monte3l/m3l-prompt-optimizer/commit/fa16ac2def9fbfa397b1c489cebce1cad1c5366b))
* **deps:** override ws to 8.23.0 or later in the deploy tools ([be0b44c](https://github.com/monte3l/m3l-prompt-optimizer/commit/be0b44c7abbb21dfe2f32d1b268a0991c20c52da))

## [1.1.5](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.1.4...m3l-prompt-optimizer--v1.1.5) (2026-11-25)


### Bug Fixes

* wrap the rewriter's examples in an examples tag ([e2ca287](https://github.com/monte3l/m3l-prompt-optimizer/commit/e2ca287fc0a1b3890e8a227fa134243b8633e54e))
* wrap the rewriter's examples in an examples tag ([9ff854c](https://github.com/monte3l/m3l-prompt-optimizer/commit/9ff854c02e357571a031d02adcf002b329b29e4d)), closes [#95](https://github.com/monte3l/m3l-prompt-optimizer/issues/95)

## [1.1.4](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.1.3...m3l-prompt-optimizer--v1.1.4) (2026-11-23)


### Bug Fixes

* **harness:** adopt the org guard starters ([2cc03ad](https://github.com/monte3l/m3l-prompt-optimizer/commit/2cc03adc3d5191222a8a76d9a6d2393354e6d9d2))
* **harness:** route NotebookEdit through the write guards ([92f41a5](https://github.com/monte3l/m3l-prompt-optimizer/commit/92f41a585eaddbea490181397a5330ff67985c17))

## [1.1.3](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.1.2...m3l-prompt-optimizer--v1.1.3) (2026-11-20)


### Bug Fixes

* run the worktree guard under a symlink or a spaced path ([c60908f](https://github.com/monte3l/m3l-prompt-optimizer/commit/c60908f133df40d29a2e8b1068ec4568b593aebe))

## [1.1.2](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.1.1...m3l-prompt-optimizer--v1.1.2) (2026-11-17)


### Miscellaneous Chores

* release 1.1.2 ([3dc5062](https://github.com/monte3l/m3l-prompt-optimizer/commit/3dc50628ccf92f06981ab2c1d8350ee35f37b0b6))

## [1.1.1](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.1.0...m3l-prompt-optimizer--v1.1.1) (2026-11-04)


### Bug Fixes

* turn thinking off only on Haiku and skip the backoff after the last try ([b5de435](https://github.com/monte3l/m3l-prompt-optimizer/commit/b5de4355d4e1b673e9086f6aa2da93a9606fd698))

## [1.1.0](https://github.com/monte3l/m3l-prompt-optimizer/compare/m3l-prompt-optimizer--v1.0.0...m3l-prompt-optimizer--v1.1.0) (2026-10-22)

- Removed `.claude-plugin/marketplace.json`: the plugin is now listed only in the
  `monte3l/m3l-plugins` catalog, as `m3l-prompt-optimizer@monte3l`. If you
  installed it from the `monte3l-prompt-optimizer` marketplace, remove that
  marketplace and install again from the catalog. The README, CONTRIBUTING and
  `UNVERIFIED.md` follow, and "Releasing" gains the step that moves the catalog
  pin.
- Changed the docs site to build with the m3l-design docs kit (`v1.1.0`) from
  `docs.config.mjs`, replacing `scripts/build-docs.mjs` and its copies of the
  renderer. A tracked `.md` file that is neither a page nor excluded now fails
  the docs check.
- Extended `scripts/doc-parity.mjs`: it now runs inside the docs check and also
  compares the model default, the guard refusal reasons, the client pause and
  skip reasons, the eval script flags and the evaluation bars with the README.
- Added a `Logged as` column to the README guard and pause tables, and option
  tables for `compare.mjs` and `crosscheck.mjs`.
- Added a smoke test after each docs deploy and a daily live check of the site.

### Features

* **docs:** build the docs site with the m3l-design docs kit ([c732814](https://github.com/monte3l/m3l-prompt-optimizer/commit/c73281475019a3853e422e4f6223055dc5031094))
* **docs:** move the docs site onto the m3l-design docs kit ([9cab88c](https://github.com/monte3l/m3l-prompt-optimizer/commit/9cab88c6f629845e0eb3f001649112216f0ba6e8))


### Bug Fixes

* **plugin:** match the manifest description to the GitHub repository ([9ca2f6d](https://github.com/monte3l/m3l-prompt-optimizer/commit/9ca2f6d1208e958b052e0e603ea57a2a52ae5fc3))

## 1.0.0 (2026-10-19)

First release. Each prompt goes through gate, client, parse and guard, and
every failure path sends the original text unchanged. A spend limit, empty
balance or rejected key pauses the mod for the session; rate limits, overload,
network errors and timeouts skip only that prompt. From here on the README's
settings, log-line prefixes and gate and guard reasons are the public contract
(see "Versioning" in [CONTRIBUTING.md](CONTRIBUTING.md)). The README's "Known limits"
section states how often a rewrite was judged worse in the project's own evaluation.

- Added REUSE compliance (`REUSE.toml`, `LICENSES/`) checked in CI.
- Added actionlint and zizmor for every workflow change.
- Added `.gitattributes` and `.editorconfig`.
- Added a secrets inventory and the accepted CI install-script risk to
  `SECURITY.md`.
- Documented the release process.
- Changed the debug log: a malformed model reply now logs
  `rewrite refused (malformed reply; …)` instead of `left unchanged`, and every
  `rewrite refused` line carries the request id.
- Added mutants for the `\raw` escape, the reply parser, the key-rejected and
  spend-limit latches, the `retry-after` cap and the unchanged branches.
- Added `scripts/doc-parity.mjs`, run by `verify`, which fails when the README
  log, gate and number contract differs from the code.
- Changed the evaluation set from 26 to 61 prompts: Italian, Spanish and German,
  typed code and error text, long prompts up to 3500 characters, prompts built
  to tempt the guard, and prompts at both gate limits. The `unchanged` and
  `rewrite` buckets are 12 each, so the 90% and 70% bars are 11 and 9 cases.
- Changed the judge calibration from 5 to 12 pairs, scored on the exact label
  and run before any case, so a wrong judge sends nothing. Every original is new.
- Changed the eval judge to adaptive thinking at `medium` effort, a reply held
  to a JSON schema, and a check that the reply finished. Added `--effort`,
  `--calibration-only`, `--repeat` and `--rewrites` to `evals/run.mjs`, and bars
  for errored and failed cases and for judge stability.
- Added tests at the exact gate and guard size limits, and four mutants that
  swap `<` for `<=` and `>` for `>=` on them.
- Added the evaluation counts to `scripts/doc-parity.mjs`.
- Changed what gates a release. A gate suite of 175 realistic prompts
  (`evals/realistic.json`, plus a private set of the maintainer's own history that is
  run locally and never committed) is held to a harm limit (95% upper limit of worse
  rewrites at most 2%), a benefit ratio (better at least 5 times worse) and a
  reliability limit. The 63 stress prompts become a diagnostic suite reported as known
  limits. The limits were fixed before any paired comparison on the realistic set existed.
- Added 24 hard calibration pairs, so the judge is checked on subtle cases (at least
  90% of them) as well as the 12 easy ones.
- Added `evals/compare.mjs`, a paired comparison of two prompts with exact tests, and
  `evals/crosscheck.mjs`, a second-model check of the judge. A sentence proposed for the
  prompt failed the comparison and was not adopted.
- Changed the system prompt so that every line of a rewrite, list items included,
  stays in the language of the prompt, and a calmed restriction keeps the reach the
  developer gave it and gains no reason, constraint or fix step, with one Spanish
  worked example. On held-out prompts it cut translations into English from 14 to 0,
  which is all of the drop in worse rewrites there (28 to 18 of 315; the other kinds
  went from 14 to 18). On the gate suite worse rewrites fell from 15 to 2 of 650
  paired samples. See `UNVERIFIED.md` item 22.
- Changed the README to say the mod was tested on Claude Code 2.1.303 and to name the
  fixes that affect `prompt.submit` rewrites.
- Changed the multi-sample rate bar to use the 95% upper confidence limit of the
  share of rewrites judged worse (at most 2%, so at most 3 of 400) instead of the
  raw count, because the same wording gave 8 and 11 worse samples in two runs.
  The rewriter calls of `--rewrites` now run one at a time, which removes the
  timeouts that came from running them alongside other calls.
- Added disambiguated twins of the two longest eval prompts, so a failure on a
  long list can be told apart from a failure on one ambiguous phrase. The eval set
  is now 63 prompts.
- Corrected the README, `CLAUDE.md`, CONTRIBUTING, SECURITY, UNVERIFIED and the
  research notes where they contradicted the code or each other.
