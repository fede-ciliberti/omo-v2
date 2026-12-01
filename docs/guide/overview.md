# What the plugin is

oh-my-opencode is a **native-first OpenCode v2 plugin**. It adds an agent roster, a project
knowledge bundle, a curated MCP set and a thin work-continuation bridge to a host that
already does everything else.

The design rule is one sentence: **never re-implement a native primitive that already
exists.**

| Concern | Owned by |
| --- | --- |
| Orchestration, the todo list, the goal loop, the subagent primitive, permissions, compaction, the TUI | OpenCode |
| The OMC agent roster and their system prompts | This plugin |
| Project skills, packaged skills and packaged commands | This plugin |
| The built-in MCP set (`websearch`, `context7`, `grep_app`, `lsp`) | This plugin |
| `.omo/boulder.json` work state and its transition into the native goal | This plugin |

That split is why the plugin is small. An earlier multi-harness edition carried its own
orchestration engine, its own task system, its own goal loop and a dozen hooks. None of that
survives: the host now provides those primitives natively, so the plugin registers content
and steps aside. See the git history if you need the old architecture.

## What a session looks like

```
You            →  prompt, /goal, /start-work
OpenCode       →  native build/plan agents, todowrite, subagent, permissions, compaction
Plugin         →  OMC agents (sisyphus default), skills, commands, MCP servers
```

1. **You set the objective.** Either a plain prompt, or `/goal` for a persistent objective
   the host keeps re-injecting until it is complete.
2. **The plan agent writes the plan.** The native `plan` agent (and the plugin's
   `prometheus`, which is constrained to `.omo/plans/**`) produces a markdown plan with
   checkboxes. Nothing about planning is plugin-specific: it is the host's plan mode plus a
   write boundary.
3. **An executor works the list.** `sisyphus` (the default agent) or `atlas` walks the
   checkboxes with `todowrite` and the native `subagent` tool, delegating self-contained
   units and verifying each one. `todowrite` is gated off by default on OpenCode v2.4.3:
   opt in with `experimental.todo: true` in `opencode.json` or `OPENCODE_FLAGS=todo`.
4. **Permissions decide the blast radius.** Each OMC agent ships native permission rules
   (`{ action, resource, effect }`), so an agent that should not edit cannot edit.
5. **The bridge carries work across sessions.** `/start-work` and `/ulw-execute` record the
   work in `.omo/boulder.json`, set the native goal from the plan, and switch the session to
   `atlas`. On a turn-completion event (`session.execution.succeeded`), when the goal is complete
   and every plan checkbox is ticked,
   the bridge clears the goal and completes the boulder work.

## The agent roster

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

The native `build` and `plan` agents keep their native mode (`primary`), permissions and model;
the plugin only hides them from the agent switcher, with `sisyphus` as the default.

## Skills and commands

- `.agents/skills` is the canonical project tree. At build time it is staged to
  `dist/content/skills`, so an installed plugin carries the skills without a consumer-side
  `.agents` tree.
- `.agents/command` holds packaged slash commands, staged to `dist/content/commands`.
- `packages/shared-skills/skills` is the shared bundle shipped as
  `@oh-my-opencode/shared-skills`.

Precedence is native catalog → user skills → project `.agents` → packaged copy, so a project
or user skill is never clobbered by a packaged duplicate. A command already provided by the
host or by the project is never overridden by a packaged one.

## MCP servers

| Name | Kind | Notes |
| --- | --- | --- |
| `websearch` | remote | Exa by default, Tavily when a Tavily key is configured |
| `context7` | remote | Library documentation |
| `grep_app` | remote | Public code search |
| `lsp` | local stdio | Spawns the vendored `packages/lsp-tools-mcp` entry; inert when it cannot be found |

User-level MCP servers configured in the host are left alone. The plugin injects only this
builtin set.

## What the plugin deliberately does not do

- It does not spawn or manage processes, daemons or binaries.
- It does not run a background task system, a team system or a monitor.
- It does not keep a second todo list, a second goal loop or a second permission model.
- It does not read a plugin configuration file. Behavior is configured through the native
  host config and the agent definitions.

## Next

- [Installation](./installation.md)
- [Orchestration](./orchestration.md)
- [Agent and model selection](./agent-model-matching.md)
- [Features reference](../reference/features.md)
- [Native coverage matrix](../parity-matrix.md)
