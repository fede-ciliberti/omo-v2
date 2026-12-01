# OpenCode configuration

The plugin adds **no config keys of its own**. Everything that configures a session is the
OpenCode host's configuration: `opencode.json` in the project, plus the host's user-level
config. This page describes only the parts of that surface the plugin interacts with.

## Where config lives

| Layer | Path | Notes |
| --- | --- | --- |
| Project | `opencode.json` at the project root | Nearest file wins |
| User | the host's config directory | Applies to every project |

Restart the host after editing either one. The plugin itself reads no file from this
surface: it is the host that parses it and then hands the plugin a context.

## Registering the plugin

```json
{
  "plugins": ["oh-my-opencode"]
}
```

- A bare package name resolves through the registry.
- A version can be pinned: `"oh-my-opencode@5.1.4"`.
- An absolute path runs a local checkout: `"/abs/path/to/repo"`.

`oh-my-openagent` is the same package under its second published name. Do not list both: two
entries load the plugin twice.

See [Installation](../guide/installation.md) for the full sequence.

## Agents

Agent overrides are keyed by agent id. The plugin guarantees these ids:
`sisyphus`, `hephaestus`, `prometheus`, `atlas`, `oracle`, `librarian`, `explore`,
`multimodal-looker`, `metis`, `momus`, `sisyphus-junior`. The native `build` and `plan`
agents are untouched except for `hidden = true`: they stay `primary` and can be configured like
any other native agent, they just do not appear in the switcher.

Typical overrides:

```jsonc
{
  "agent": {
    // Model per agent. There is no plugin-level model chain.
    "sisyphus": { "model": "anthropic/claude-opus-5-5" },
    "explore": { "model": "openai/gpt-6-luna-fast" },
    "librarian": { "model": "openai/gpt-6-luna-fast" },
    "oracle": { "model": "openai/gpt-6-astra" }
  }
}
```

Two things to know before you override an agent:

- **The plugin registers the agent's permissions.** If you want a different boundary, express
  it in the same native permission shape (`{ action, resource, effect }`, last match wins).
  See [permissions](./features.md#permissions).
- **The plugin composes `sisyphus` and `atlas` prompts from the model family it detects.**
  Changing their model changes the overlay; no config is needed for that, and none is
  offered.

## MCP servers

The plugin injects four builtin servers (`websearch`, `context7`, `grep_app`, `lsp`). Any
server you declare in the host config is left alone and merged beside them:

```jsonc
{
  "mcp": {
    "my-server": {
      "type": "remote",
      "url": "https://example.com/mcp"
    }
  }
}
```

Notes on the builtin set:

- `websearch` uses Exa unless a Tavily key is configured.
- `context7` sends `CONTEXT7_API_KEY` when set.
- `lsp` is a local stdio server that spawns the vendored `packages/lsp-tools-mcp` entry. If
  that entry is missing, the server is registered with an inert command and its tools are
  simply unavailable; the plugin still loads.

## Permissions

Permissions are a native concept. The plugin registers a base policy and per-agent rules;
your host-level policy still applies, and an agent rule is only the agent's own view. The
rules the plugin ships, and why the base starts with an allow-all catch-all, are documented
in [features → permissions](./features.md#permissions).

If a prompt appears to hang on a permission question, the cause is almost always an `ask`
that nothing is answering: `ask` only resolves while its tab is focused.

## Skills

Skill discovery is native. The plugin adds sources (project `.agents/skills`, the packaged
copy, the shared bundle) but does not change the lookup rules: a native or user skill wins
over a packaged duplicate of the same id.

The host's own skill directories remain the place for your personal skills.

## Model providers

Provider auth and model resolution are the host's. The plugin:

- never writes provider configuration;
- never requires an API key of its own;
- never sets a fallback chain or a reasoning level.

The only environment variables it reads are the optional keys for the builtin MCP servers
(`EXA_API_KEY`, `TAVILY_API_KEY`, `CONTEXT7_API_KEY`).

## What you will not find here

There is no plugin config file, no `omo.json`, no harness block, no profile, no category
table and no plugin schema. Those belonged to an earlier multi-harness edition and are gone.
If a page or a config snippet shows one, it is describing history, not this plugin.

## See also

- [Installation](../guide/installation.md)
- [Agent and model selection](../guide/agent-model-matching.md)
- [Features reference](./features.md)
