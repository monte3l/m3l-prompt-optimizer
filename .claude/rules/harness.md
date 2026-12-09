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
| `.claude/hooks/guard-secret-writes.mjs`, `.claude/hooks/guard-double-background.mjs` | Verbatim org starters from `monte3l/.github` (`blueprint/files/`): no `.env` writes or literal secrets (in a file edit, a notebook edit or a Bash command), and no double backgrounding. Biome skips them so template sync can refresh them, and both fail closed on a payload they cannot read |
| `.claude/hooks/require-signoff.sh` | Blocks a `git commit` without a DCO sign-off (`-s` or `--signoff`), because the `dco` lane of `verify.yml` needs `Signed-off-by`. Registered first on the Bash matcher. A verbatim org starter (`monte3l/.github`, `blueprint/files/`). It is Bash, so Biome does not see it: change the starter, not this copy |
| `.claude/hooks/guard-git-push-signed.mjs` | Blocks a `git push` that contains unsigned commits, where `commit.gpgsign` is on. It reads a push inside `&&`, a pipe, `$(...)`, `bash -c` or `git -C DIR`, and fails closed on a payload it cannot read. A verbatim org starter (`monte3l/.github`, `blueprint/files/`) with its helper `.claude/hooks/lib/signed-range.mjs`, which lives there and not in `bin/lib/` because a plugin's top-level `bin/` goes on every user's `PATH`. Biome skips both: change the starter, not this copy |
| `.claude/hooks/guard-shell-portability.mjs` | Blocks a Bash command that is certain to fail under zsh or with macOS BSD tools (an unquoted glob in a `--flag=value`, `sed -i SCRIPT`, `head -n 0`, and the like). It fires only where `SHELL` is zsh or the platform is macOS. A verbatim org starter (`monte3l/.github`, `blueprint/files/`, also the m3l-groundwork `harness-extras` pack). Biome skips it: change the starter, not this copy |
| `.claude/hooks/guard-readonly-bash.mjs` | Limits read-only subagents such as `invariant-reviewer` to non-mutating Bash. Its roster is `.claude/hooks/lib/agent-roster.mjs`, empty because the repo has no writer agents |
| `.claude/hooks/write-compact-handoff.mjs`, `.claude/hooks/reinject-compact-handoff.mjs` | The compaction handoff pair. They write `tmp/`, which is gitignored |
| `.claude/hooks/statusline.mjs`, `.claude/hooks/statusline-layout.mjs` | The status line. The m3l-design colors come from `env.GROUNDWORK_STATUSLINE_THEME` in `.claude/settings.json` |
| `.claude/skills/subagent-rows/` | The `subagent-rows` mod, which replaces the deprecated `subagentStatusLine` key |
