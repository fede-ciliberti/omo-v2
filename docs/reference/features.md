# Features reference

Everything in this page is provided by the plugin. Anything not listed here is a native
OpenCode primitive and is documented by the host, not by this project.

| Surface | Registered by | Content |
| --- | --- | --- |
| Agents | `registerAgents` (`packages/omo-opencode/src/v2/agents.ts`) | The OMC roster with native permission rules; `sisyphus` becomes the default agent |
| Skills | `registerSkills` (`packages/omo-opencode/src/v2/skills.ts`) | Project `.agents/skills`, the packaged copy and the shared bundle |
| MCP servers | `registerMcp` (`packages/omo-opencode/src/v2/mcp.ts`) | `websearch`, `context7`, `grep_app`, `lsp` |
| Commands | `registerCommands` (`packages/omo-opencode/src/v2/commands.ts`) | The boulder bridge plus the packaged commands |

## Agents

The plugin registers eleven agents beside the native `build` and `plan` agents, which keep
their native mode (`primary`), permissions and model but are hidden from the agent switcher.

| Agent | Mode | Role |
| --- | --- | --- |
| `sisyphus` | primary | Default orchestrator: plans with todos, sizes the search before exploring, delegates |
| `hephaestus` | primary | Autonomous deep worker: explores, then completes the task end to end |
| `prometheus` | primary | Planner in interview mode: writes `.omo/plans/*.md` and never implements |
| `atlas` | primary | Executes a plan through the native `subagent` primitive until the list is done |
| `oracle` | subagent | Read-only consultant for hard debugging and architecture calls |
| `librarian` | subagent | External code and documentation research through GitHub, Context7 and web search |
| `explore` | subagent | Parallel-friendly contextual search over the local codebase |
| `multimodal-looker` | subagent | Reads PDFs, images and diagrams that need interpretation |
| `metis` | subagent | Pre-planning consultant that surfaces ambiguity and failure points |
| `momus` | subagent | Reviews a plan for clarity, verifiability and completeness |
| `sisyphus-junior` | subagent | Focused executor with the same discipline and no delegation |

`sisyphus` becomes the default agent because it is registered with the orchestrator doctrine
and the broadest delegation latitude. `hephaestus` is a reduced identity port: it ships its
own prompt and permissions but not the full doctrine, and its prompt says so.

### The two doctrines

`sisyphus` and `atlas` carry a long base doctrine composed at request time with a per-model-
family overlay (`packages/omo-opencode/src/v2/agents/sisyphus-doctrine.ts`,
`atlas-doctrine.ts`, `family-overlays.ts`, `atlas-family-overlays.ts`). The registry lives in
`agents/doctrine-hook.ts` and applies through one `ctx.session.hook("context")`.

Every primitive the doctrines name is a native one: `subagent`, `todowrite`, `shell`,
`read`, `grep`, `glob`. No doctrine refers to a tool that this plugin used to add and no
longer adds.

### Delegation

Delegation is the native `subagent` tool. One call per delegated child; independent calls go
in the same message so they run in parallel. A child is continued by passing its returned
session id, not by restarting it. `sisyphus-junior` has `subagent` denied, so it cannot
re-delegate; `oracle`, `librarian` and `explore` are read-only and cannot write.

## Permissions

Permissions are native rules: an ordered array of `{ action, resource, effect }` where
`effect` is `allow`, `deny` or `ask`, evaluated **last match wins**.

The plugin registers rules per agent. It does not add a permission system, and it does not
override any host-level policy.

### Base policy

Every OMC agent starts from the same base:

```jsonc
[
  { "action": "*",       "resource": "*",            "effect": "allow" },
  { "action": "read",    "resource": "*.env",        "effect": "ask"   },
  { "action": "read",    "resource": "*.env.*",      "effect": "ask"   },
  { "action": "read",    "resource": "*.env.example","effect": "allow" }
]
```

Why the leading allow-all: registering an agent **replaces** its permission list, so without
a catch-all every action the definition does not enumerate (`external_directory`,
`websearch`, `skill`, `subagent`, `execute`, MCP tools) would fall through to the evaluator's
default `ask`. A pending `ask` is only answered while its tab is focused, so a background
session would block forever. The allow-all keeps the native default instead of hanging.

The three secret rules mirror the documented native read policy and come after the catch-all,
so they win. An agent-specific `deny` declared later still wins over everything.

### Per-agent rules

| Agent | Rules after the base |
| --- | --- |
| `sisyphus`, `hephaestus` | `allow question` |
| `prometheus` | `deny subagent *`, then `allow subagent` per read-only id; `deny edit *`; `allow edit .omo/plans/**` |
| `atlas` | none beyond the base |
| `sisyphus-junior` | `deny subagent` |
| `oracle`, `librarian` | `deny edit`, `deny subagent` |
| `explore` | `deny edit`, `deny subagent`, `allow lsp_symbols`, `allow lsp_goto_definition`, `allow lsp_find_references`, `allow lsp_diagnostics` |
| `multimodal-looker` | `deny *`, then `allow read` and the secret rules re-asserted |
| `metis`, `momus` | `deny edit` |

`prometheus` is the sharpest example of the point: it may inspect anything, may write only
`.omo/plans/**`, and may not delegate. The plan-write boundary is therefore a permission
rule, not a prose instruction the model can drift from.

`multimodal-looker` re-asserts the secret rules after its blanket `allow read` because rules
are last-match-wins; a broad read allow placed last would turn the documented `ask` into a
silent allow.

## Skills

Skills are registered through the native skill catalog. The sources, in precedence order:

1. **The native catalog** — whatever the host already provides.
2. **The user tree** — `~/.config/opencode/skills`, read-only.
3. **The project tree** — `.agents/skills` in the working project.
4. **The packaged copies** — `dist/content/skills` (the staged project tree) and
   `packages/shared-skills/skills` (the `@oh-my-opencode/shared-skills` bundle).

A skill id already present is never replaced by a later source, so a project or user skill is
never clobbered by a packaged duplicate.

The shared bundle carries the discipline skills: `ulw-plan`, `ulw-execute`, `ulw-research`,
`review-work`, `git-master`, `debugging`, `frontend`, `programming`, `refactor`,
`visual-qa`, `ast-grep`, `lsp-setup`, `init-deep`, `browser`, `data-scientist`,
`coding-agent-sessions`, `remove-ai-slops`, `ultimate-browsing`.

`.agents/skills` carries the project skills (`work-with-pr`, `opencode-qa`, `publish`,
`security-research`, `tech-debt-audit`, `github-triage`, `pre-publish-review`,
`remove-deadcode`, `hyperplan`, `omomomo`, `get-unpublished-changes`), staged the same way.

Skills are content, not code paths: loading one prepends instructions to the agent's prompt.
An embedded MCP server declared in a skill's frontmatter is started by the host's skill-MCP
machinery, not by this plugin.

## Commands

Two sources:

- **The boulder bridge** (`/start-work`, `/ulw-execute`, `/stop-continuation`) — registered
  by `registerCommands` and described in the [orchestration guide](../guide/orchestration.md).
  The bridge is the single writer of `.omo/boulder.json`.
- **Packaged commands** — `.agents/command` staged to `dist/content/commands`:
  `hyperplan`, `refactor`, `publish`, `handoff`, `security-research`, `remove-deadcode`,
  `remove-ai-slops`, `get-unpublished-changes`, `omomomo`.

A command id already provided by the host or by the project is never overridden.

## MCP servers

| Name | Kind | Configuration |
| --- | --- | --- |
| `websearch` | remote | Exa by default; Tavily when a Tavily key is configured |
| `context7` | remote | Sends the `CONTEXT7_API_KEY` header when the key is present |
| `grep_app` | remote | Public code search |
| `lsp` | local stdio | Spawns the vendored `packages/lsp-tools-mcp` entry, resolved from the workspace layout or the published layout |

The servers are injected through `ctx.mcp.transform(editor => editor.set(name, config))`. A
server that cannot be resolved stays registered with an inert command (the `lsp` case) rather
than failing the plugin.

User-level MCP servers configured in the host are untouched: the plugin injects only this
builtin set and never rewrites the host's `mcp` map.

## Work-state bridge

`/start-work` and `/ulw-execute` are the plugin's only stateful behavior:

- they select or create a work entry in `.omo/boulder.json`;
- they set the native goal from the plan checklist;
- they switch the session agent to `atlas`;
- they prompt once;
- on turn completion (`session.execution.succeeded`, `session.idle` fallback), they complete
  the work and clear the goal when the goal is complete,
  every top-level checkbox is `[x]`, and the final verification wave approved.

`/stop-continuation` clears the goal, interrupts the session and marks the work `paused`.
The full contract, including the state file shape, is in the
[orchestration guide](../guide/orchestration.md#the-boulder-bridge).

## What is native, not plugin

These are host primitives. The plugin registers content for some of them and never wraps,
replaces or duplicates them:

| Primitive | Provided by |
| --- | --- |
| `/goal` | OpenCode |
| The `plan` agent and plan mode | OpenCode |
| `subagent` | OpenCode |
| `todowrite` | OpenCode |
| Permission evaluation | OpenCode |
| Compaction | OpenCode |
| `glob`, `grep`, `shell`, `read`, `write`, `edit` | OpenCode |
| TUI, sidebar, keymaps | OpenCode |
| MCP client lifecycle | OpenCode |

`todowrite` is gated off by default on OpenCode v2.4.3: opt in with
`experimental.todo: true` in `opencode.json` or `OPENCODE_FLAGS=todo` before the loop can
track units of work through it.

The [native coverage matrix](../parity-matrix.md) records this split row by row.

## Removed surfaces

The plugin used to ship a task system, background agents, a team mode, a monitor, a hash-
anchored edit tool, a comment checker, an LSP tool family, an OpenClaw integration and a
multi-harness config. All of it is gone: those jobs are native now, or out of scope. The git
history holds the old implementation; nothing in this page describes it as current.
