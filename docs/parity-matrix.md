# Native coverage matrix

The plugin is **native-first**: every general-purpose primitive is provided by the OpenCode
host, and the plugin contributes only what the host does not have. This page records that
split row by row, with the code that backs each row.

There are no "parity" claims here. The earlier multi-harness edition measured parity against
other harnesses; those harnesses are out of scope for this codebase. What matters now is
**coverage of each native primitive** and the short list of things the plugin adds.

## Native primitives

| Primitive | Who provides it | Plugin's part | Evidence |
| --- | --- | --- | --- |
| `/goal` (persistent objective) | OpenCode | Reads and sets it from the boulder bridge; never keeps a second goal store | `packages/omo-opencode/src/v2/commands.ts` (`GOAL_COMMAND`, `opencode.goal`) |
| Plan agent and plan mode | OpenCode (`plan` agent) | Adds `prometheus`, a planner whose writes are permission-bound to `.omo/plans/**` | `packages/omo-opencode/src/v2/agents.ts` (`PROMETHEUS_PERMISSIONS`) |
| `subagent` (delegation) | OpenCode | The doctrines teach one-call-per-unit and continuation by session id; junior/oracle/librarian/explore deny it | `packages/omo-opencode/src/v2/agents/*-doctrine.ts`, `agents.ts` |
| `todowrite` | OpenCode | The bridge's prompt makes one top-level checkbox one unit; no second todo store | `packages/omo-opencode/src/v2/commands/templates.ts` |
| Permission evaluation | OpenCode | Registers per-agent rules `{ action, resource, effect }`, last match wins | `packages/omo-opencode/src/v2/agents.ts` (`BASE_PERMISSIONS`, `SECRET_READ_PERMISSIONS`, `PROMETHEUS_PERMISSIONS`) |
| Compaction | OpenCode | Nothing; no compaction hook is registered | `packages/omo-opencode/src/v2/index.ts` (four registers only) |
| `glob` | OpenCode | Nothing | `packages/omo-opencode/src/v2/index.ts` |
| `grep` | OpenCode | Nothing | `packages/omo-opencode/src/v2/index.ts` |
| `shell` / `bash` | OpenCode | Nothing; the doctrines run tooling through it | `packages/omo-opencode/src/v2/commands/templates.ts` |
| `read` / `write` / `edit` | OpenCode | Permission rules only, per agent | `packages/omo-opencode/src/v2/agents.ts` |
| `question` | OpenCode | `allow question` for the communicative primaries | `packages/omo-opencode/src/v2/agents.ts` |
| MCP client lifecycle | OpenCode | Injects the builtin server set through `ctx.mcp.transform` | `packages/omo-opencode/src/v2/mcp.ts` |
| Skill catalog and discovery | OpenCode | Adds three sources through `ctx.skill.transform`, never replacing an existing id | `packages/omo-opencode/src/v2/skills.ts` |
| Command catalog | OpenCode | Adds the bridge and packaged commands; never overrides a host or project command | `packages/omo-opencode/src/v2/commands.ts` |
| TUI, sidebar, keymaps | OpenCode | Nothing | `packages/omo-opencode/src/v2/index.ts` |
| Session persistence, turn-completion events | OpenCode | Observes `session.execution.succeeded` (`session.idle` fallback) to complete boulder work | `packages/omo-opencode/src/v2/commands.ts` |

The rule behind the "nothing" cells: the plugin composes exactly four registers in
`packages/omo-opencode/src/v2/index.ts` — agents, MCP, skills, commands. If a capability is
not one of those four, it is not the plugin's.

`todowrite` is presented here as the tracker, but the host gates it off by default on
OpenCode v2.4.3: opt in with `experimental.todo: true` in `opencode.json` or
`OPENCODE_FLAGS=todo`.

## Plugin-unique features

| Feature | What it is | Evidence |
| --- | --- | --- |
| OMC agent roster | Eleven agents (four primary, seven subagent) with their own system prompts and permission rules, registered beside the native `build` and `plan` agents (kept `primary`, hidden from the switcher) | `packages/omo-opencode/src/v2/agents.ts` |
| Sisyphus and Atlas doctrines | Long base doctrines composed at request time with a per-model-family overlay through one `session.hook("context")` | `agents/sisyphus-doctrine.ts`, `agents/atlas-doctrine.ts`, `agents/family-overlays.ts`, `agents/atlas-family-overlays.ts`, `agents/doctrine-hook.ts` |
| Boulder / goal bridge | `/start-work`, `/ulw-execute`, `/stop-continuation`: the single writer of `.omo/boulder.json`, which selects work, sets the native goal, switches to `atlas`, and completes the work on `session.execution.succeeded` (`session.idle` fallback) | `packages/omo-opencode/src/v2/commands.ts`, `commands/objective.ts`, `commands/templates.ts`, `packages/boulder-state/src/` |
| Plan-write boundary | `prometheus`: `edit` denied everywhere except `.omo/plans/**`, `subagent` allowed only to the read-only roster | `packages/omo-opencode/src/v2/agents.ts` (`PROMETHEUS_PERMISSIONS`) |
| Packaged skills | The `.agents/skills` project tree staged to `dist/content/skills` (`work-with-pr`, `opencode-qa`, `hyperplan`, …), plus the `@oh-my-opencode/shared-skills` bundle (`ulw-plan`, `ulw-execute`, `ulw-research`, `review-work`, `git-master`, …) | `packages/omo-opencode/src/v2/skills.ts`, `script/build-content.ts`, `packages/shared-skills/skills` |
| Packaged commands | `.agents/command` staged to `dist/content/commands` (`hyperplan`, `refactor`, `publish`, `handoff`, …) | `packages/omo-opencode/src/v2/commands.ts`, `.agents/command` |
| Curated MCP set | `websearch`, `context7`, `grep_app`, and a local stdio `lsp` that spawns the vendored `packages/lsp-tools-mcp` entry | `packages/omo-opencode/src/v2/mcp.ts` |
| Base permission policy | An allow-all catch-all plus the native secret-read policy, so unlisted actions keep the native default instead of blocking on an unanswered `ask` | `packages/omo-opencode/src/v2/agents.ts` (`BASE_PERMISSIONS`) |

## Deliberately absent

These are not gaps to close. They were removed because the native host covers the job or
because they were out of scope:

- a task system, background agents and a task DAG — native `subagent` plus `todowrite`;
- a team mode and a mailbox — out of scope;
- a monitor, a hash-anchored edit tool, a comment checker, an LSP tool family — native tools
  or out of scope;
- an OpenClaw integration, telemetry, platform binaries and an installer — out of scope;
- a plugin configuration file, model profiles and category routing — the host's config and
  model resolution own them.

## How this matrix stays honest

Each row's evidence path is a file in this repository:

```bash
test -e packages/omo-opencode/src/v2/agents.ts       # and every other path above
grep -c 'registerAgents\|registerMcp\|registerSkills\|registerCommands' \
  packages/omo-opencode/src/v2/index.ts             # 4
```

If a row's code disappears, the row is wrong. Fix the row; do not restore the code to keep a
table green.
