# .agents/ — Project-Scope Skills & Commands (Migration Target)

**Generated:** 2026-08-24 / f3642fcda

## OVERVIEW

Project-scope skills + slash commands. `.agents/` is the SINGLE authoritative project tree: the `.opencode/` duplicate skill tree was removed on 2026-11-30 (11 skills; 9 commands, and the only command tree since 2026-10-24).

Loaded by [`packages/omo-opencode/src/features/opencode-skill-loader/`](../packages/omo-opencode/src/features/opencode-skill-loader/).

## SKILLS (11)

| Skill | Purpose |
|-------|---------|
| `work-with-pr/` | Full PR lifecycle |
| `github-triage/` | Read-only issue/PR triage with evidence reports |
| `hyperplan/` | Adversarial multi-agent planning |
| `pre-publish-review/` | 12-agent pre-publish release gate |
| `get-unpublished-changes/` | Skill form of the `/get-unpublished-changes` command |
| `omomomo/` | Skill form of the `/omomomo` easter egg |
| `publish/` | Skill form of the `/publish` command |
| `remove-deadcode/` | Skill form of the `/remove-deadcode` command |
| `security-research/` | Parallel security research audit via native `subagent` fan-out: 3 vulnerability hunters + 2 PoC engineers |
| `opencode-qa/` | opencode CLI/TUI/event-stream QA: hook-fired assertions via SSE, session DB inspection, tmux TUI smoke; helper scripts each ship `--self-test` |
| `tech-debt-audit/` | Technical-debt audit across 9 dimensions via AST-grep/grep; emits `TECH_DEBT_AUDIT.md` |

The 5 "NEW" skills here are skill-format equivalents of slash commands that live in `.agents/command/`. They allow the same instructions to be triggered either by an explicit `/command` invocation OR by skill auto-loading on matching prompts. The `opencode-qa` and `tech-debt-audit` skills are not command-forms.

## COMMANDS (9 slash commands)

Single source: `.agents/command/`. The `.opencode/command/` duplicate tree was removed on
2026-10-24 because the two copies had drifted (`remove-deadcode.md` used `category="deep"` in
one and `"deep-low"` in the other).

- `/get-unpublished-changes`
- `/handoff`
- `/hyperplan`
- `/omomomo`
- `/publish`
- `/refactor`
- `/remove-ai-slops`
- `/remove-deadcode`
- `/security-research`

## OTHER CONTENTS

- `background-tasks.json` — Runtime state (parallel to `.opencode/background-tasks.json` during the transition).
- `skills/.npmignore` — Co-located npm exclusion guard for internal-only assets (`__*`, `.private/`, `.draft/`). Root `.npmignore` does not work for directories listed in `package.json#files` under Bun 1.3.x, so the guard lives next to the published content and `script/package-layout-exclusion.test.ts` enforces it.

## MIGRATION STATUS

| Concern | Plan |
|---------|------|
| Why did TWO directories exist? | `.opencode/` was the legacy layout, `.agents/` the future-proof name after the harness rename. The skill duplicates are gone; `.opencode/` now holds only non-skill state. |
| Where do NEW skills go? | `.agents/` only. Do NOT add new entries to `.opencode/`. |

## CONVENTIONS

- **All project skills live in `.agents/skills/`.** There is no duplicate skill tree.
- **Slash commands stay in `.agents/command/`.** It is the only command tree.

## ANTI-PATTERNS

- Never add a skill to `.opencode/`.
- Never recreate a duplicate project skill tree.
