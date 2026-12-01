# Installation

oh-my-opencode is an **OpenCode v2 plugin**. It is not a harness, a CLI or a binary: it is
code your OpenCode host imports, and it registers agents, skills, MCP servers and commands
over the native plugin API. Everything else (the TUI, the goal loop, the todo list, the
permission model, the subagent primitive) belongs to OpenCode.

There is no installer, no subcommand and no downloaded artifact.

## Requirements

- An OpenCode **v2** host (`@opencode/plugin` 2.x). The plugin is built against that API.
- [Bun](https://bun.sh) if you build this repository yourself. Loading a published package
  needs nothing beyond the host.

## Install from the registry

Add the package to the `plugins` array of your OpenCode config (`opencode.json`):

```json
{
  "plugins": ["oh-my-opencode"]
}
```

The package is published under two names. `oh-my-opencode` and `oh-my-openagent` are the
same plugin; use whichever your configuration already references.

```json
{
  "plugins": ["oh-my-openagent"]
}
```

Restart the host after changing the config. The host resolves the package through its
`exports` map (`exports["."].import` → `dist/index.js`) and imports the plugin at startup.

### Pin a version

A moving tag can stay frozen in the host's package cache between restarts. Pin an exact
version when reproducibility matters more than automatic updates:

```json
{
  "plugins": ["oh-my-opencode@5.1.4"]
}
```

## Install from this checkout

To run a local build instead of a published one:

```bash
bun install
bun run build
```

The build produces `dist/index.js` (the plugin bundle), `dist/content/skills` (the packaged
`.agents/skills` tree) and `dist/content/commands`. Point the host at the absolute path of
the repository root:

```json
{
  "plugins": ["/absolute/path/to/this/repo"]
}
```

A path plugin is resolved through the same `exports` map, so **the build must exist before
the host starts**. If the host reports that it cannot import the plugin, check that
`dist/index.js` is present and rebuild.

## What you get after install

| Surface | What lands in the host |
| --- | --- |
| Agents | The OMC roster (`sisyphus` becomes the default agent) beside the native `build` and `plan` agents, which stay `primary` but are hidden from the switcher |
| Skills | The project `.agents/skills` tree, the packaged copy in `dist/content/skills`, and the shared bundle from `@oh-my-opencode/shared-skills` |
| MCP servers | `websearch`, `context7`, `grep_app` and a local stdio `lsp` |
| Commands | The boulder bridge (`/start-work`, `/ulw-execute`, `/stop-continuation`) plus the packaged commands in `.agents/command` |

Each register is isolated: a failing register is logged and the remaining ones still run.
Nothing about a native primitive is replaced.

## Verify the install

1. **The roster is visible.** In a session, list the available agents. The native `build`
   and `plan` agents must still be there, and `sisyphus`, `hephaestus`, `prometheus`,
   `atlas`, `oracle`, `librarian`, `explore`, `multimodal-looker`, `metis`, `momus` and
   `sisyphus-junior` must appear beside them.
2. **A skill resolves.** Ask the agent to load a packaged skill by name (for example
   `ulw-plan`); the packaged set is registered on every catalog build, so it resolves and
   loads without extra steps. If it does not, first confirm the plugin loaded at all (step 1,
   the agent roster), then that `dist/content/skills` and the shared bundle from
   `@oh-my-opencode/shared-skills` exist. A skill that fails to resolve while the roster is
   present is a registration problem, not a content-staging one.
3. **An MCP server answers.** `context7` and `grep_app` connect on their own. The local
   `lsp` server needs `packages/lsp-tools-mcp` built (`bun run build:lsp-tools-mcp`); until
   then it stays registered with an inert command instead of failing the plugin.
4. **The bridge is present.** `/start-work` exists as a command. It writes
   `.omo/boulder.json` only when it is invoked; a session that never runs it is untouched.

## Provider authentication

The plugin does not talk to model providers itself. Agents inherit whatever providers and
credentials the host is authenticated against, and each agent's model is whatever the host
resolves for that agent. Configure provider auth with the host's own tooling; the plugin
needs no key of its own.

Environment variables the built-in MCP servers read:

| Variable | Used by | Effect |
| --- | --- | --- |
| `EXA_API_KEY` | `websearch` | Selects Exa |
| `TAVILY_API_KEY` | `websearch` | Selects Tavily when set |
| `CONTEXT7_API_KEY` | `context7` | Sent as the `CONTEXT7_API_KEY` header when present |

## Updating

Repoint the version in `plugins` and restart the host. For a checkout install, pull, run
`bun install && bun run build`, and restart. Nothing is written outside the repository and
`.omo/` state.

## Uninstalling

Remove the entry from `plugins` and restart. Then delete whatever state you want gone:

- `.omo/boulder.json` and `.omo/plans/` in your projects — work state created by the bridge
  and the plan agent.
- Any installed copy of the package in the host's package cache.

The plugin writes nothing else.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| Host starts but no OMC agents | The plugin failed to import (missing `dist/index.js`, bad path, or a host pinned to OpenCode v1) | Rebuild; verify the path is the repository **root**; verify the host is v2 |
| Agents appear, skills do not | The packaged skills were never staged (`dist/content/skills` missing) or the catalog build did not register them; a registration defect is not a staging one | Rebuild (`bun run build`, or `bun run build:content` for content only); confirm `dist/content/skills` and the `@oh-my-opencode/shared-skills` bundle exist, then reload the host |
| `lsp` tools unavailable | The vendored LSP server was never built | `bun run build:lsp-tools-mcp` |
| Plugin loads, then the whole plugin disappears | One register threw; check the host log for `[OMC] v2 register<X> failed` | The failing register is logged; the others keep running |
| Prompts hang on a permission | An agent rule matched and the host is waiting for an answer | See [permissions](../reference/features.md#permissions); the plugin prepends an allow-all base so unlisted actions keep the native default |

## Next

- [Overview](./overview.md) — what the plugin adds to a native session.
- [Orchestration](./orchestration.md) — the goal, the plan and the boulder bridge.
- [Features reference](../reference/features.md) — the full surface.
