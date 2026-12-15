---
paths:
  - "**/*.md"
  - "design/**"
  - "vendor/engine-types/**"
  - "scripts/engine-types.mjs"
  - "tools/ci/check.mjs"
  - "tools/ci/lib/**"
---

# Docs (Markdown pages, `design/`, `vendor/engine-types/`)

Moved out of `.claude/CLAUDE.md`, so the docs detail loads only when you edit a
page, the design copy or the type snapshot.

- The project publishes no docs site (tracker: M3L-298): GitHub renders the
  Markdown. `node tools/ci/check.mjs` holds every page to the m3l-design rules
  that need no site: no italics outside `CHANGELOG.md`, `docs/research/`,
  `.claude/`, `.groundwork/` and `.github/`, at most two alerts in a row, no
  open code fence, and every relative link and anchor resolves. It also checks
  `design/` against `design/SHA256SUMS`. Its tests are
  `tools/ci/check.test.mjs`, run with `node --test`.
- `PARITY` in `tools/ci/check.mjs` lists `scripts/doc-parity.mjs`. Add a
  README-against-code check to that module, not as a separate workflow step. Do
  not reword source lines to satisfy it: `scripts/guard-break.mjs` matches them
  verbatim, so fix the README.
- `tools/ci/lib/parity.mjs` and `tools/ci/lib/markdown-checks.mjs` are copied
  from m3l-output-governor, which took them from the m3l-design docs kit. The
  vendored kit under `design/source/docs-kit/` stays in the design copy, but
  nothing here runs it.
- `verify.yml` runs `tsc -p .` in the `quality` lane against `vendor/engine-types/`,
  a snapshot of the types an interactive `claude --plugin-dir .` session writes
  (a headless run does not, `UNVERIFIED.md`, and no command writes them). A Claude
  Code bump in `tools/ci/package.json` leaves the snapshot behind: `--check` then
  warns and passes, and fails only on a snapshot newer than the pin. The
  `SessionEnd` hook in `.claude/settings.json` runs `--refresh-if-newer`, so the
  next interactive `claude --plugin-dir .` session on a version up to the pin
  refreshes it; commit the change.
