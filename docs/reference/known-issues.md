# Known issues

Bugs that are present in the current release and have been deliberately deferred. Each entry
states the symptom, the workaround and the status.

The plugin itself is small. Most entries below are host or provider behavior that a plugin
user can hit, kept here because the workaround is not obvious.

## #5911 — Worktree merge status can ignore dirty filesystem changes

- **Affects**: agent-managed worktree handoff and cleanup flows, including `--make-pr` and
  `--ship` deliveries.
- **Symptom**: a worktree can be reported as already merged when `HEAD` matches the target
  branch, even though modified, untracked or ignored task-state files still exist only in the
  worktree. Commit ancestry is not the whole truth.
- **Workaround**: before deleting a worktree or accepting "already merged", run
  `git status --short --untracked-files=all` from the worktree root. If task state may be
  ignored, also run `git status --short --ignored --untracked-files=all -- .omo`. Delete only
  once the tree is clean or the remaining changes were intentionally copied, committed or
  discarded.
- **Status**: Open. https://github.com/code-yeongyu/oh-my-openagent/issues/5911

## #5850 — A delegated planner can fall into native plan mode

- **Affects**: runs where planning is delegated through the native `plan` agent while the
  host's experimental plan mode is active.
- **Symptom**: the delegated planner can use the native plan workflow, write under
  `.opencode/plans/` (or the host data directory's `plans/`), and show the native `plan_exit`
  approval prompt instead of returning a plan under `.omo/plans/` to the parent. The nested
  approval can offer to switch that child to build mode; leaving it unresolved keeps the
  synchronous parent waiting.
- **Workaround**: if a native `plan_exit` prompt appears inside a delegated planner, do not
  switch that nested child to build mode. Interrupt back to the parent and ask it to recover
  the plan output, or plan with `prometheus`, whose writes are permission-bound to
  `.omo/plans/**`.
- **Status**: Open. https://github.com/code-yeongyu/oh-my-openagent/issues/5850

## #5367 — A pinned `@latest` plugin can stay cached after an update

- **Affects**: installs that load the plugin through the host's package sandbox under
  `~/.cache/opencode/packages/`.
- **Symptom**: a newer version is available and the host is restarted, but the older package
  keeps loading. Clearing the general npm cache does not necessarily change the sandbox path.
- **Why**: the host installs the plugin into a sandbox of its own and reuses that copy as long
  as it exists, without re-resolving the tag. A moving tag such as `@latest` stays frozen.
- **Workaround**: remove the stale sandbox and reinstall the entry in the same config scope:

  ```sh
  rm -rf ~/.cache/opencode/packages/oh-my-openagent@latest \
         ~/.cache/opencode/packages/oh-my-opencode@latest
  ```

  Then restart. Pinning an exact version avoids the class of problem entirely.
- **Status**: The caching belongs to the host's package resolver. Open.
  https://github.com/code-yeongyu/oh-my-openagent/issues/5367

## #5050 — The host can hang during startup before the plugin runs

- **Affects**: startup with external plugins and a cold package cache.
- **Symptom**: `opencode --pure` starts, but a normal start stalls after the host logs that it
  is loading the plugin.
- **Workaround**: avoid the npm resolver path with an absolute path plugin entry
  (`"plugins": ["/abs/path/to/repo"]`) or pre-populate the host's package cache. If the log
  points at a malformed or locked `opencode.db`, back it up and remove it; the host recreates
  it, but local session history is lost.
- **Status**: Open, upstream in the host.
  https://github.com/code-yeongyu/oh-my-openagent/issues/5050

## #3835 / #3456 — OpenCode Desktop shows only native agents

- **Affects**: Desktop sessions where a terminal lists the OMC agents but the Desktop agent
  selector shows only native agents such as Build and Plan.
- **Symptom**: the plugin loaded, the agents exist, and Desktop still hides them.
- **First check**: inspect the Desktop log for a failed plugin load and for missing files under
  `~/.cache/opencode/packages/<spec>/node_modules`.
- **Workaround**: close Desktop, remove the plugin's package sandbox, and reinstall from the
  same working directory. If the plugin loads in a terminal but not in Desktop, compare the
  user and project `opencode.json` files: a closer project config can shadow the one you
  inspected.
- **Status**: Open, Desktop GUI behavior.
  https://github.com/code-yeongyu/oh-my-openagent/issues/3835 ·
  https://github.com/code-yeongyu/oh-my-openagent/issues/3456

## #4184 — Custom provider models without `limit` do not auto-compact

- **Affects**: OpenAI-compatible custom providers whose models are declared in
  `opencode.json` without a `limit` block.
- **Symptom**: the host sees a context of `0`, auto-compaction never triggers, and long
  sessions overflow the model window. Compaction is native, so a plugin user hits it.
- **Workaround**: add a `limit` block per model:

  ```json
  {
    "glm-5.1": {
      "name": "GLM-5.1",
      "limit": { "context": 200000, "output": 16384 }
    }
  }
  ```

- **Status**: Open. https://github.com/code-yeongyu/oh-my-openagent/issues/4184

## #3435 — Anthropic subscription auth may reject prompts containing `opencode`

- **Affects**: Anthropic subscription-token routes. API-key routes may behave differently.
- **Symptom**: a `Third-party apps now draw from extra usage, not plan limits...` rejection
  for one project while similar projects keep working.
- **Likely trigger**: upstream filtering sensitive to the literal string `opencode` in project
  rules, system text or prompt identifiers.
- **Workaround**: in project files such as `AGENTS.md`, prefer `oh-my-openagent`, `OMO` or
  `OpenCode` over the lowercase literal when targeting Anthropic subscription providers.
- **Status**: Open upstream. https://github.com/code-yeongyu/oh-my-openagent/issues/3435

## #3303 — Windows install behind a proxy can fail before the plugin loads

- **Affects**: Windows hosts behind an HTTP(S) proxy, especially a first start that asks the
  host to fetch the package.
- **Symptom**: only default agents appear, or the host logs a proxy URL error before the
  plugin loads.
- **Workaround**: launch the host from a shell that exports `HTTP_PROXY` and `HTTPS_PROXY`, or
  preinstall the package under the host's Windows config prefix:

  ```bat
  npm install oh-my-opencode@latest --prefix "%APPDATA%\\opencode"
  ```

  Then restart and confirm the OMC agents appear.
- **Status**: Open. https://github.com/code-yeongyu/oh-my-openagent/issues/3303

## Accepted limitations of the native-first plugin

These are not bugs; they are consequences of the native-first contract.

- **No per-agent generation tuning in the agent definition.** The plugin API's agent info has
  no temperature, max-tokens or reasoning field. The allowlisted generation fields
  (`temperature`, `maxTokens`, `topP`, `topK`) are applied at request time through
  `session.hook("context")` for `sisyphus` and `atlas` only. Reasoning effort stays with the
  provider/model configuration.
- **No per-agent fallback chain.** Model failover is the host's and the provider's concern.
  The plugin never retries on a different model.
- **No plugin configuration file.** Behaviour is configured through the native host config and
  the agent definitions. See [OpenCode configuration](./opencode-config.md).
- **`hephaestus` is a reduced identity port.** It ships its own prompt and permissions, not
  the full doctrine; its prompt states the limitation.
- **The `lsp` MCP server needs the vendored package built.** Until `bun run build:lsp-tools-mcp`
  has run, the server is registered with an inert command and its tools are unavailable. The
  plugin still loads.
