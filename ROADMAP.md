# ROADMAP

- [What This Is](#what-this-is)
- [Where It Stands](#where-it-stands)
- [Architecture Direction](#architecture-direction)
- [Native-First, Not Native-Only](#native-first-not-native-only)
- [Layers](#layers)
- [Non-Goals](#non-goals)
- [Decision Principle](#decision-principle)

## What This Is

oh-my-opencode is a harness for agents.

The human is not the worker. The agent is the worker. The human says what they want and then
leaves. The agent does the work. The human does not come back to fix details, to clarify, or at
all.

This does not make agents better at small tasks. It makes it possible to hand off big tasks —
the kind where a human would normally stay in the loop for hours.

## Where It Stands

The multi-harness period is over. What remains is one OpenCode v2 plugin plus the packages it
actually needs:

- The plugin registers agents, skills, MCP servers and commands over the native plugin API and
  owns nothing else.
- The goal loop, the todo list, the plan agent, the `subagent` primitive, permissions and the
  terminal UI are native.
- One hybrid bridge (`.omo/boulder.json` plus the `/start-work`, `/ulw-execute` and
  `/stop-continuation` commands) ties a written plan to the native goal and completes it when
  the plan is genuinely finished.

The earlier multi-harness edition and the V1 architecture were removed. They live in git
history, not in this tree.

## Architecture Direction

The codebase is built for the agent doing the work, not for the human reading it. A structure
that is harder for a human but easier for the agent stays; a pattern that adds friction to the
agent's reasoning goes.

The hierarchy of expression:

1. **Skill** — static knowledge, zero runtime cost
2. **MCP** — an external tool behind a process boundary
3. **Native tool** — the host already ships it; use it instead of re-implementing
4. **Plugin registration** — the host exposes a transform for it; compose there

The order is not dogma. Agent performance is the only metric.

## Native-First, Not Native-Only

The plugin exists because two things are missing from a stock native session: a curated agent
roster with real orchestration doctrine, and the project knowledge bundle.

Everything else it deliberately does not own. Re-implementing a native primitive buys nothing
and costs a permanent compatibility surface. The sharpest historical example is the main loop:
a plugin that injects prompts through a hook observing idle or error edges can double-run work,
loop, and corrupt session state. The plugin avoids that class of design by composing only the
documented transforms, and by issuing at most one native prompt per bridge command through the
native session API.

So: extend the host where it exposes a seam, and keep the plugin's own surface small enough to
read in one sitting.

## Layers

| Layer | Packages | Boundary |
| --- | --- | --- |
| Core | `utils`, `model-core`, `boulder-state`, `lsp-core`, `mcp-stdio-core` | Pure TypeScript, no host dependency, testable in isolation |
| Skills | `shared-skills` | Static `SKILL.md` bundle |
| MCP | `lsp-tools-mcp` (vendored, Node-targeted) | stdio process boundary |
| Adapter | `omo-opencode` | The only package that imports `@opencode/plugin` |
| Web | `web` | Independent application, outside the plugin publish surface |

The dependency rule is downward: the adapter may consume core, skills and MCP; core packages
never import the adapter and never import the host API.

## Non-Goals

- We will not add a second harness adapter.
- We will not re-implement a native primitive (goal, todos, subagent, permissions, terminal).
- We will not prioritize human-readable file organization over agent loop performance.
- We will not fill in unspecified human details as a primary objective. The harness completes
  what was stated, using the model's natural representation.

## Decision Principle

When in doubt, prefer the representation that requires the least reasoning from the agent doing
the work.

If that makes the directory structure messy for a human, the directory structure is wrong for
humans and right for agents.
