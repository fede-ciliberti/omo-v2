# Install

oh-my-opencode is an **OpenCode v2 plugin**, not a CLI and not a binary. There is no installer
to run and no artifact to download: the host imports the package, and the plugin registers
agents, skills, MCP servers and commands over the native plugin API.

Add it to the `plugins` array of your OpenCode config (`opencode.json`):

```json
{
  "plugins": ["oh-my-opencode"]
}
```

`oh-my-opencode` and `oh-my-openagent` are the same package; use whichever name your config
already references. Restart the host after changing the config.

<!-- install-tabs:start -->
The marketing site renders this block as the interactive install tabs. The widget prints one
command per platform:

- macOS and Linux: `curl -fsSL https://get.omo.dev/install.sh | bash`
- Windows PowerShell: `irm https://get.omo.dev/install.ps1 | iex`
- Windows cmd: `powershell -ExecutionPolicy Bypass -c "irm https://get.omo.dev/install.ps1 | iex"`

Those one-line commands belong to the site's tabbed widget. The plugin itself is enabled
through the `plugins` array above, which is the only install mechanism this repository ships.

<!-- install-tabs:end -->

Two details cover the rest of the config:

- **Pin a version** when reproducibility matters: `"plugins": ["oh-my-opencode@5.1.4"]`.
- **Use a local build** instead of a published one: run `bun install` and `bun run build` in
  this checkout, then point the host at the absolute path of the repository root with
  `"plugins": ["/absolute/path/to/this/repo"]`. `dist/index.js` must exist before the host
  starts.

## Requirements

- An OpenCode **v2** host (`@opencode/plugin` 2.x). The plugin is built against that API.
- [Bun](https://bun.sh) only if you build this repository yourself. Loading a published
  package needs nothing beyond the host.

## What lands after install

| Surface | What the host gets |
| --- | --- |
| Agents | The OMC roster (`sisyphus` becomes the default agent) beside the native `build` and `plan` agents, which stay `primary` but are hidden from the switcher |
| Skills | The project `.agents/skills` tree, the packaged copy in `dist/content/skills`, and the shared bundle from `@oh-my-opencode/shared-skills` |
| MCP servers | `websearch`, `context7`, `grep_app` and a local stdio `lsp` |
| Commands | The boulder bridge (`/start-work`, `/ulw-execute`, `/stop-continuation`) plus the packaged commands in `.agents/command` |

Each register is isolated: a failing one is logged and the others still run. Nothing about a
native primitive is replaced.

## Verify the install

1. **The roster resolves.** List the available agents. The native `build` and `plan` agents are
   still registered (as `primary`) but are hidden from the switcher, with `sisyphus`,
   `hephaestus`, `prometheus`, `atlas`, `oracle`, `librarian`, `explore`, `multimodal-looker`,
   `metis`, `momus` and `sisyphus-junior` beside them.
2. **A skill resolves.** Ask the agent to load a packaged skill by name (for example
   `ulw-plan`); the packaged set is registered on every catalog build, so it resolves and
   loads. If it does not, confirm the plugin loaded at all (step 1) and that
   `dist/content/skills` plus the shared bundle exist; a skill that fails to resolve while
   the roster is present is a registration problem, not a staging one.
3. **An MCP server answers.** `context7` and `grep_app` connect on their own. The local `lsp`
   server needs the vendored server built (`bun run build:lsp-tools-mcp`); until then it stays
   registered with an inert command instead of failing the plugin.
4. **The bridge is present.** `/start-work` exists as a command and writes `.omo/boulder.json`
   only when it is invoked.

## Updating

Repoint the version in `plugins` and restart the host. For a checkout install, pull, run
`bun install` and `bun run build`, then restart.

## Next

- [Installation](./installation.md) — the full install page, including uninstall and
  troubleshooting.
- [Overview](./overview.md) — what the plugin adds to a native session.
- [Orchestration](./orchestration.md) — the goal, the plan and the boulder bridge.
