import { describe, expect, it } from "bun:test"
import { OMO_AGENTS, evaluate, registered } from "./fixtures/permission-harness"

/**
 * Permission contract for the OMO v2 agents.
 *
 * `registerAgents` replaces `agent.permissions`, so it also replaces the base
 * policy opencode ships for builtin agents. Any action the definition does not
 * enumerate then falls through to the evaluator's default `ask`, and a pending
 * `ask` is only answered while its TUI tab is focused — a background session
 * blocks forever. These tests pin the invariant: no known action may resolve to
 * `ask`, and the explicit denies must keep winning.
 */

// Every action the v2 permission evaluator can receive (docs/permissions).
const ACTIONS = [
  "read",
  "edit",
  "glob",
  "grep",
  "shell",
  "subagent",
  "skill",
  "question",
  "webfetch",
  "websearch",
  "external_directory",
  "execute",
  "opencode_list_mcp_resources",
  "opencode_read_mcp_resource",
  "brave_search_brave_web_search",
]

// The V1 tool names that must never survive as permission actions.
const V1_ALIASES = ["bash", "task", "apply_patch", "write"]

describe("OMO v2 agent permissions", () => {
  it("never falls through to `ask` for a known action", async () => {
    const agents = await registered()
    const failures: string[] = []

    for (const id of OMO_AGENTS) {
      const agent = agents.get(id)
      expect(agent).toBeDefined()
      for (const action of ACTIONS) {
        const effect = evaluate(action, "*", agent?.permissions ?? []).effect
        if (effect === "ask") failures.push(`${id}: ${action} -> ask`)
      }
    }

    expect(failures).toEqual([])
  })

  it("keeps the explicit denies authoritative", async () => {
    const agents = await registered()
    const effect = (id: string, action: string) => evaluate(action, "*", agents.get(id)?.permissions ?? []).effect

    // Orchestrators delegate through the native `subagent` action.
    expect(effect("sisyphus", "subagent")).toBe("allow")
    expect(effect("hephaestus", "subagent")).toBe("allow")

    // Read-only consultants must not mutate or spawn work.
    for (const id of ["oracle", "librarian", "explore"]) {
      expect(effect(id, "edit")).toBe("deny")
      expect(effect(id, "subagent")).toBe("deny")
    }
    expect(effect("oracle", "external_directory")).toBe("allow")

    // sisyphus-junior is a leaf: no delegation of its own.
    expect(effect("sisyphus-junior", "subagent")).toBe("deny")

    // multimodal-looker stays read-only.
    expect(effect("multimodal-looker", "read")).toBe("allow")
    expect(effect("multimodal-looker", "shell")).toBe("deny")
  })

  it("uses v2 action names (no inert v1 aliases)", async () => {
    const agents = await registered()

    for (const id of OMO_AGENTS) {
      const actions = new Set((agents.get(id)?.permissions ?? []).map((rule) => rule.action))
      expect([id, V1_ALIASES.filter((alias) => actions.has(alias))]).toEqual([id, []])
    }

    const prometheus = new Set((agents.get("prometheus")?.permissions ?? []).map((rule) => rule.action))
    expect(prometheus.has("edit")).toBe(true)
    expect(prometheus.has("subagent")).toBe(true)

    const explore = new Set((agents.get("explore")?.permissions ?? []).map((rule) => rule.action))
    expect(explore.has("edit")).toBe(true)
    expect(explore.has("subagent")).toBe(true)
  })
})
