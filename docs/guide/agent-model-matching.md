# Agent and model selection

The plugin registers **agents**, not model chains. Which model an agent runs on is resolved
by the OpenCode host from its own config, so "agent-model matching" is three separate
things:

1. **The host picks the model.** Your session model drives the primary agent; the host's
   per-agent configuration and provider auth decide everything else.
2. **The plugin shapes the prompt for the model family it detects.** `sisyphus` and `atlas`
   ship a base doctrine plus a per-family overlay, applied through one
   `session.hook("context")`. The family is derived from the resolved model id.
3. **You can override any agent** through the native agent configuration.

Nothing in the plugin sets a default model id, a fallback chain or a reasoning level. There
is no plugin model profile and no plugin config file.

## The roster and what each role needs

| Agent | Mode | What the role needs |
| --- | --- | --- |
| `sisyphus` | primary | A strong, instruction-following orchestrator that can hold a long todo list and delegate. The reference configuration for the orchestration doctrine. |
| `hephaestus` | primary | A model that explores before acting and completes end to end without supervision. |
| `prometheus` | primary | A planning model that interviews before writing. Its writes are permission-bound to `.omo/plans/**`. |
| `atlas` | primary | A model that works a checklist literally and delegates through `subagent` until the list is done. |
| `oracle` | subagent | Maximum reasoning, low volume: hard debugging and architecture calls. |
| `librarian` | subagent | Fast, cheap and tool-happy: external documentation and code search. |
| `explore` | subagent | Fast and cheap: local pattern discovery, run many times in parallel. |
| `multimodal-looker` | subagent | A model with vision, for PDFs, screenshots and diagrams. |
| `metis` | subagent | A strong reasoner used once per planning session to surface ambiguity. |
| `momus` | subagent | A strong reasoner used once per plan, reviewing for clarity and verifiability. |
| `sisyphus-junior` | subagent | A capable executor with the same discipline and no delegation. |

Two rules that pay for themselves:

- **Do not put your most expensive model on `explore` or `librarian`.** They are high-volume
  search roles. Speed matters; depth is wasted.
- **Do not put a small model on `oracle`, `metis` or `momus`.** These roles run rarely and
  each one is a decision point; a weak model rubber-stamps.

## Overriding a model

Use the host's native agent configuration. The agent id is the key the plugin registers, so
the override lands on the right agent:

```jsonc
{
  "agent": {
    "sisyphus": { "model": "anthropic/claude-opus-5-5" },
    "explore": { "model": "openai/gpt-6-luna-fast" },
    "librarian": { "model": "openai/gpt-6-luna-fast" },
    "oracle": { "model": "openai/gpt-6-astra" },
    "prometheus": { "model": "anthropic/claude-opus-5-5" },
    "atlas": { "model": "anthropic/claude-opus-5-5" }
  }
}
```

The block key and the supported fields belong to the host's config schema, not to the
plugin. What the plugin guarantees is the **agent id**: `sisyphus`, `hephaestus`,
`prometheus`, `atlas`, `oracle`, `librarian`, `explore`, `multimodal-looker`, `metis`,
`momus`, `sisyphus-junior`. An override keyed by one of those lands on that agent. See
[OpenCode configuration](../reference/opencode-config.md).

### Choosing a model for the orchestrators

`sisyphus` and `atlas` carry the largest prompts and the most tool calls per turn. They work
best on models that follow long, mechanics-driven instructions literally. They work worst on
models that prefer to invent their own plan, or that lose the thread of a nested todo list
after a few tool calls.

`prometheus` is the opposite shape: it interviews, writes markdown and never implements, so a
communicative model is a better fit than the most powerful reasoner.

## How the prompt adapts to the model family

The doctrine for `sisyphus` and `atlas` is composed at request time:

```
system prompt = base doctrine + <family overlay for the resolved model>
```

Family detection reads the model id (last path segment, so a provider prefix never selects a
family) and maps it to one of a fixed set of families: the Kimi line, the GPT line, the
Claude Fable/Opus lines, GLM, Gemini, and a `fallback` overlay for anything unrecognised.
The `fallback` overlay is empty: an unknown model gets the base doctrine unchanged.

The overlay also carries the allowlisted generation fields (`temperature`, `maxTokens`,
`topP`, `topK`). Native agent info has no per-agent generation tuning in this API, so those
values are applied through the same `session.hook("context")` seam. The family table lives in
`packages/omo-opencode/src/v2/agents/model-family.ts`; the overlays live beside it in
`family-overlays.ts` and `atlas-family-overlays.ts`.

The practical consequence: **swapping the session model changes the prompt**, not the agent.
A Claude-family model gets the Claude-flavoured overlay; a GPT-family model gets the
GPT-flavoured one. No configuration is needed for that.

## What the plugin does not do

- It does not pick a model for you. No profile, no lane, no recommended ladder, no fallback
  chain.
- It does not retry on a different model when one fails. Failover is the host's/provider's
  concern.
- It does not read a model list from a plugin config file.

If an agent looks like it is running on the wrong model, the answer is in the host's agent
configuration or its provider resolution, not in this plugin.

## Further reading

- [OpenCode configuration](../reference/opencode-config.md) — the native config surface
- [Features reference](../reference/features.md) — permissions and the agent roster in detail
- [Orchestration](./orchestration.md) — how the roster works a plan
