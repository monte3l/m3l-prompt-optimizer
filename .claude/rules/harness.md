---
paths:
  - ".claude/**"
---

# Harness hooks (`.claude/`)

Split out of `.claude/CLAUDE.md` so the per-file detail loads only when you
work on the harness. Every hook is registered in `.claude/settings.json`.

| File | What it does |
| --- | --- |
| `.claude/hooks/block-generated-edit.mjs` | Pre-edit: refuses edits to `design/source/`, `design/tokens.css` and `.claude-plugin/types/` |
| Post-edit hook | Runs `guard-break.mjs --stale-only` |
| `.claude/hooks/guard-js-extension.mjs` | Added by `/customize`: relative imports in `.ts` need a `.js` specifier |
| `.claude/hooks/guard-secret-writes.mjs`, `.claude/hooks/guard-double-background.mjs` | Verbatim org starters from `monte3l/.github` (`blueprint/files/`): no `.env` writes or literal secrets (also in a notebook edit), and no double backgrounding. Biome skips them so template sync can refresh them, and both fail closed on a payload they cannot read |
| `.claude/hooks/guard-readonly-bash.mjs` | Limits read-only subagents such as `invariant-reviewer` to non-mutating Bash. Its roster is `.claude/hooks/lib/agent-roster.mjs`, empty because the repo has no writer agents |
| `.claude/hooks/write-compact-handoff.mjs`, `.claude/hooks/reinject-compact-handoff.mjs` | The compaction handoff pair. They write `tmp/`, which is gitignored |
| `.claude/hooks/statusline.mjs`, `.claude/hooks/statusline-layout.mjs` | The status line. The m3l-design colors come from `env.GROUNDWORK_STATUSLINE_THEME` in `.claude/settings.json` |
| `.claude/skills/subagent-rows/` | The `subagent-rows` mod, which replaces the deprecated `subagentStatusLine` key |
