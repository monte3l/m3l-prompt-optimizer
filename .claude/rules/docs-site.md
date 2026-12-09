---
paths:
  - "**/*.md"
  - "docs.config.mjs"
  - "design/**"
  - "vendor/engine-types/**"
  - "scripts/engine-types.mjs"
  - ".github/workflows/docs.yml"
  - ".github/workflows/docs-live.yml"
---

# Docs site (Markdown pages, `docs.config.mjs`, `design/`, `vendor/engine-types/`)

Moved out of `.claude/CLAUDE.md` word for word, so the docs kit detail loads
only when you edit a page, the site config or the type snapshot.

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
