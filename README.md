# oh-my-opencode — a native-first OpenCode v2 plugin

> Fork of [code-yeongyu/oh-my-openagent](https://github.com/code-yeongyu/oh-my-openagent),
> licensed under the [Sustainable Use License 1.0](./LICENSE.md) and maintained as an
> internal-use build. Upstream notices are preserved in [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).

This repository is an **OpenCode v2 plugin**, not a harness of its own. It composes four
registration surfaces over the native plugin API — agents, skills, MCP servers and commands —
and then steps out of the way. Orchestration, the goal loop, the todo list, the permission
model, the subagent primitive and the TUI all belong to OpenCode itself.

That split is deliberate: the plugin adds the OMC agent roster and the project knowledge
bundle, and never re-implements a native primitive that already exists.

## Install

Add the package to the `plugins` array of your OpenCode v2 config (`opencode.json`):

```json
{
  "plugins": ["oh-my-opencode"]
}
```

The package is published as `oh-my-opencode` and dual-published as `oh-my-openagent`
(`exports["."].import` → `dist/index.js`).

To run this checkout instead of the published build:

```bash
bun install
bun run build
```

```json
{
  "plugins": ["/absolute/path/to/this/repo"]
}
```

Restart the host after changing the config. A plugin loaded from a directory is resolved
through the package `exports` map, so the build must exist before the host starts.

There is no installer, no subcommand and no downloaded binary. The plugin is code the host
imports.

## What the plugin registers

| Surface | Registered by | Content |
| --- | --- | --- |
| Agents | `registerAgents` (`packages/omo-opencode/src/v2/agents.ts`) | The OMC roster with native permission rules; `sisyphus` becomes the default agent |
| Skills | `registerSkills` (`packages/omo-opencode/src/v2/skills.ts`) | The project tree (`.agents/skills`), the packaged copy (`dist/content/skills`) and the shared bundle (`packages/shared-skills/skills`) |
| MCP servers | `registerMcp` (`packages/omo-opencode/src/v2/mcp.ts`) | `websearch`, `context7`, `grep_app` and `lsp` |
| Commands | `registerCommands` (`packages/omo-opencode/src/v2/commands.ts`) | The boulder bridge (`/start-work`, `/ulw-execute`, `/stop-continuation`) plus the packaged project commands in `.agents/command` |

Each register is isolated in the entry point (`packages/omo-opencode/src/v2/index.ts`): a
failure is logged and the remaining registers still run. Cleanup functions are composed and
disposed in reverse order.

## Agents

The native `build` and `plan` agents keep their native mode (`primary`), permissions and model;
the plugin only hides them from the agent switcher, with `sisyphus` as the default. On top of
them the plugin registers the OMC roster, each with its own system prompt and native permission
rules:

| Agent | Mode | Role |
| --- | --- | --- |
| `sisyphus` | primary | Default orchestrator: plans with todos, sizes the search before exploring, delegates |
| `hephaestus` | primary | Autonomous deep worker: explores, then completes the task end to end |
| `prometheus` | primary | Planner in interview mode: writes `.omo/plans/*.md` and never implements |
| `atlas` | primary | Executes a plan through the native `subagent` primitive until the list is done |
| `oracle` | subagent | Read-only consultant for hard debugging and architecture calls |
| `librarian` | subagent | External code and documentation research through GitHub, Context7 and web search |
| `explore` | subagent | Parallel-friendly contextual grep over the local codebase |
| `multimodal-looker` | subagent | Reads PDFs, images and diagrams that need interpretation |
| `metis` | subagent | Pre-planning consultant that surfaces ambiguity and failure points |
| `momus` | subagent | Reviews a plan for clarity, verifiability and completeness |
| `sisyphus-junior` | subagent | Focused executor with the same discipline and no delegation |

Permissions are native rules (`{ action, resource, effect }`, last match wins), not a parallel
permission system. A base allow-all policy is prepended so unlisted actions keep the native
default instead of hanging on an unanswered prompt, and `.env` reads keep their native `ask`.
`prometheus` is the sharpest example: `edit` is denied everywhere except `.omo/plans/**`, and
`subagent` is denied outright.

## Workflow

The loop is native. You set a goal with `/goal`, the plan agent writes a plan, the executor
works through it with `todowrite` and `subagent`, and permissions decide what each step may
touch. `todowrite` is a host primitive that the host gates off by default on OpenCode v2.4.3:
opt in with `experimental.todo: true` in `opencode.json` or `OPENCODE_FLAGS=todo`.

The plugin adds one thin hybrid bridge on top of that loop:

- `/start-work` and `/ulw-execute` select or create the boulder work in `.omo/boulder.json`,
  switch the session to `atlas`, set the native goal from the plan and prompt once. `plan`
  and `worktree` arguments plus `--make-pr` / `--ship` delivery modes are parsed by the bridge.
- `/stop-continuation` clears the native goal, interrupts the session and pauses the boulder
  work.
- On `session.idle`, when the native goal reports `complete`, every top-level plan checkbox is
  `[x]` and the final verification wave is approved, the bridge completes the boulder work and
  clears the goal. An open checkbox means the bridge does nothing.

The bridge is the single writer of `.omo/boulder.json`: the agent only ever edits the plan.

## MCP servers

| Name | Kind | Notes |
| --- | --- | --- |
| `websearch` | remote | Exa by default; Tavily when a Tavily key is configured |
| `context7` | remote | Library documentation; sends `CONTEXT7_API_KEY` when present |
| `grep_app` | remote | Public code search |
| `lsp` | local stdio | Spawns the vendored `packages/lsp-tools-mcp` entry directly, resolved from the workspace or published layout; stays disabled with an inert command when the entry cannot be found |

User-level MCP servers configured in the host are left alone; the plugin only injects this
builtin set.

## Skills and commands

`.agents/` is the single canonical project tree:

- `.agents/skills` — project skills, staged to `dist/content/skills` at build time so an
  installed plugin carries them without a consumer-side `.agents` tree.
- `.agents/command` — packaged slash commands, staged to `dist/content/commands`.
- `packages/shared-skills/skills` — the shared bundle shipped through the
  `@oh-my-opencode/shared-skills` package.

Precedence is native catalog → user skills → project `.agents` → packaged copy, so a project
or user skill is never clobbered by the packaged duplicate. A command already provided by the
host or the project is never overridden by a packaged one.

`ctx.skill.transform` defers its callback to catalog-build time, and the host rebuilds the
catalog per location/workspace. Every registration therefore has to be decided inside the
callback against that build's `editor.list()`; a set kept across builds would let the first
build consume the ids and leave every later build — the ones the model and `/api/skill` read —
empty.

## Repository layout

```
packages/
├── omo-opencode/        # the plugin: src/v2/ is the entire entry surface
├── utils/               # shared helpers (deep-merge, frontmatter, file utils)
├── model-core/          # model resolution pipeline
├── boulder-state/       # .omo/boulder.json state machine and plan checklist parsing
├── lsp-core/            # harness-neutral LSP engine and MCP entry helpers
├── mcp-stdio-core/      # JSON-RPC stdio framing and dispatch
├── lsp-tools-mcp/       # vendored Node-targeted LSP MCP server (npm + vitest)
├── shared-skills/       # the shared SKILL.md bundle
└── web/                 # marketing site, out of scope for the plugin
```

## Development

```bash
bun install
bun run typecheck   # tsgo across root, script and every workspace package
bun test            # Bun test suite
bun run build       # plugin bundle + content staging + declarations
```

`bun run build:lsp-tools-mcp` builds the vendored LSP server (`npm ci` + build) when you need
its `dist/`. `bun run build:content` restages `.agents` on its own. See
[CONTRIBUTING.md](./CONTRIBUTING.md) for the contribution workflow and
[AGENTS.md](./AGENTS.md) for the full architecture notes.

## Documentation

| Doc | Contents |
| --- | --- |
| [docs/guide/installation.md](./docs/guide/installation.md) | Install and load the plugin |
| [docs/guide/overview.md](./docs/guide/overview.md) | What the plugin adds to a native session |
| [docs/guide/orchestration.md](./docs/guide/orchestration.md) | Goal, plan, todos and the boulder bridge |
| [docs/guide/agent-model-matching.md](./docs/guide/agent-model-matching.md) | Which agent runs on which model |
| [docs/reference/features.md](./docs/reference/features.md) | Feature reference |
| [docs/reference/opencode-config.md](./docs/reference/opencode-config.md) | Host configuration reference |
| [ROADMAP.md](./ROADMAP.md) | Direction and non-goals |

## History

An earlier multi-harness edition and the V1 architecture were removed. They are not part of
this codebase; see the git history for that work.

## License

[Sustainable Use License 1.0](./LICENSE.md) — internal business use. Redistributed
components are listed in [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).
