# src/ — the plugin surface

The entire plugin lives in `src/v2/`. There is no other entry, no CLI tree, and no second
plugin contract. If you change anything here you change the plugin a host loads.

## Overview

`v2/index.ts` exports `omoV2Plugin = Plugin.define({ id: "oh-my-openagent", setup })`. Setup
composes four registers over the native extension points and returns a cleanup function. Each
register is wrapped in its own `try/catch`, so one failure is logged and the rest still
compose; cleanups are collected and disposed in reverse order.

```
index.ts
├── agents.ts   + agents/
├── mcp.ts
├── skills.ts
├── commands.ts + commands/
└── content-root.ts   (shared by skills.ts and commands.ts)
```

## Key files

| File | Purpose |
| --- | --- |
| `v2/index.ts` | `Plugin.define` entry; register composition; reverse cleanup |
| `v2/agents.ts` | `OMC_AGENTS`, `BASE_PERMISSIONS`, `SECRET_READ_PERMISSIONS`, `PROMETHEUS_PERMISSIONS`, `registerAgents` |
| `v2/agents/sisyphus-doctrine.ts`, `atlas-doctrine.ts` | Canonical orchestration doctrines |
| `v2/agents/doctrine-hook.ts`, `family-overlays.ts`, `model-family.ts` | Per-model-family request shaping applied through one `session.hook("context")` |
| `v2/skills.ts` | `parseSkillFrontmatter`, `registerSkills`, precedence and dedupe |
| `v2/mcp.ts` | `createBuiltinMcps`, `toV2ServerConfig`, `createLspServerConfig`, `registerMcp` |
| `v2/commands.ts` | Bridge commands, plan selection, goal objective, `handleIdle`, packed command registration |
| `v2/commands/objective.ts`, `templates.ts` | Goal objective builder (delivery modes) and the prompt template |
| `v2/content-root.ts` | `resolveContentDirs`, `packagedContentRootPath` |

## Registration contracts

**Agents.** `registerAgents` calls `ctx.agent.transform(editor => …)` and `editor.update(id,
fn)` per definition (upsert), then `editor.default("sisyphus")`. It sets `name`, `description`,
`mode`, `system`, `hidden = false`, an optional `color`, and `permissions`. Because assigning
`agent.permissions` replaces the host's base policy, every definition is prefixed with
`BASE_PERMISSIONS`. After the roster it hides the native `build` and `plan` agents
(`hidden = true`, mode untouched). The same call installs the doctrine hook, which is the
returned cleanup's only lever.

**Skills.** `registerSkills` reads `SKILL.md` files (plain, quoted and block-scalar
frontmatter), builds `Skill.Info` values and registers them with `ctx.skill.transform`. Scan
order defines precedence: native catalog → user tree → project `.agents` → packaged `content/`
→ shared bundle, with id dedupe so nothing clobbers a project or user skill. The user tree is
read only.

**MCP.** `registerMcp` builds the builtin map (`websearch`, `context7`, `grep_app`, `lsp`),
converts each to the native `ServerConfig` shape and calls `ctx.mcp.transform(editor =>
editor.set(name, config))`. The LSP server resolves the vendored entry from disk (workspace
layout, then `node_modules` layout) and falls back to an inert command so the host never spawns
a broken server. User-configured servers are not re-injected.

**Commands.** `registerCommands` adds `/start-work`, `/ulw-execute` and `/stop-continuation`,
then the packaged project commands that do not collide with a host or project name. It also
subscribes to the turn-completion event (`session.execution.succeeded`, with `session.idle`
as a fallback) and runs the completion transition.

## Agents

`OMC_AGENTS` is the roster. `sisyphus`, `hephaestus`, `prometheus` and `atlas` are primary;
`oracle`, `librarian`, `explore`, `multimodal-looker`, `metis`, `momus` and `sisyphus-junior`
are subagents. Native `build` and `plan` keep their native mode (`primary`), permissions, paths
and model: the plugin only sets `hidden = true` on them so they drop out of the agent switcher.

Permissions are native rules evaluated last-match-wins. The base policy is allow-all plus the
secret-read `ask`, so unlisted actions keep the native default rather than blocking on an
unanswered prompt in a background session. `prometheus` may delegate only to the read-only
agents (`explore`, `librarian`, `metis`, `momus`, `oracle`, `multimodal-looker`) and denies every
`edit` outside `.omo/plans/**`; every implementer stays denied. The end-to-end matrix is pinned by
`packages/omo-opencode/test/v2-contract/agent-permission-matrix.test.ts`, which runs the real
`registerAgents` and the real evaluator.

## Goal and boulder bridge

The goal loop, the plan agent, `subagent`, `todowrite` and permissions are native. `todowrite`
is gated off by default on OpenCode v2.4.3 (opt in with `experimental.todo: true` in
`opencode.json` or `OPENCODE_FLAGS=todo`), so the bridge never depends on it being present.
This module
adds exactly one bridge, and it is the **single writer** of `.omo/boulder.json`:

- Start: pick a plan (`.omo/plans/*.md`, or one active work), record or resume the work,
  `ctx.session.switchAgent({ agent: "atlas" })`, `ctx.session.command({ name: "goal" })` with
  the built objective, then one `ctx.session.prompt`. On any failure the previous boulder
  state is restored before the error propagates.
- Stop: clear the goal, interrupt, pause the work.
- Complete: on a turn-completion event (`session.execution.succeeded`, `session.idle`
  fallback) for a bridged session, require goal status `complete` **and**
  `getPlanChecklist(...).remaining === 0` **and** `isFinalWaveApproved(planPath)`, then
  `completeBoulder` and clear the goal. Otherwise return without touching state.

The agent edits plans. Nothing else may write the boulder file.

## Packaged content

`.agents/skills` and `.agents/command` are canonical. `script/build-content.ts` copies them to
`dist/content/{skills,commands}`. `resolveContentDirs` probes the project `.agents` tree first
and the packaged `content/` second, and returns only directories that exist — so the dev repo
and an installed plugin behave the same way.

## Tests

`packages/omo-opencode/test/v2-contract/` holds the contract suite (permission matrix,
subagent protocol). Module tests are co-located (`v2/*.test.ts`, `v2/agents/*.test.ts`). Style
is given/when/then. Never assert authored prompt or documentation prose; assert machine-consumed
fields, byte equality between shipped artifacts, or observable behavior.

## QA

Any change here is a change to what a host loads. Drive the real host, then write the evidence
under `.omo/evidence/<YYYYMMDD>-<slug>/` (gitignored) and summarize it in the PR body. The
[`opencode-qa`](../../../.agents/skills/opencode-qa/SKILL.md) skill maps the blast radius and
ships the isolated scripts; isolation is mandatory so the host's real state is never read or
written. `bun test` and `bun run typecheck` are prerequisites, not QA.

## Conventions

- Relative imports inside the module; no path aliases.
- `index.ts` files are barrels only — no business logic.
- One concern per file; no catch-all helper modules.
- Never `as any`, never a suppressed error, never an empty `catch`.
- Every register returns a disposer; the entry point owns the reverse-order cleanup.
