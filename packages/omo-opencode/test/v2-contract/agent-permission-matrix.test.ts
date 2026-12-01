import { describe, expect, it } from "bun:test"
import { OMO_AGENTS, evaluate, registered, type Agent, type Rule } from "./fixtures/permission-harness"

/**
 * Per-agent permission matrix.
 *
 * Every expectation below is derived by running the REAL `registerAgents` and
 * the real last-match-wins evaluator, so a rule edit that widens or narrows an
 * agent's reach fails here instead of shipping.
 *
 * Columns: action on resource `*` unless the row names a resource.
 */

type Effect = Rule["effect"]

const effectOf = (agents: Map<string, Agent>, id: string, action: string, resource = "*"): Effect =>
  evaluate(action, resource, agents.get(id)?.permissions ?? []).effect

const MATRIX: ReadonlyArray<readonly [id: string, action: string, expected: Effect]> = [
  // Atlas ships no rules of its own: the native base policy is the whole policy.
  ["atlas", "edit", "allow"],
  ["atlas", "shell", "allow"],
  ["atlas", "subagent", "allow"],
  ["atlas", "read", "allow"],
  ["atlas", "glob", "allow"],
  ["atlas", "grep", "allow"],

  // Sisyphus: base policy plus an explicit `question` allow.
  ["sisyphus", "edit", "allow"],
  ["sisyphus", "shell", "allow"],
  ["sisyphus", "subagent", "allow"],
  ["sisyphus", "read", "allow"],
  ["sisyphus", "glob", "allow"],
  ["sisyphus", "grep", "allow"],
  ["sisyphus", "question", "allow"],

  // Prometheus: planner. Reads anything, writes only plan artifacts, never delegates.
  ["prometheus", "subagent", "deny"],
  ["prometheus", "shell", "allow"],
  ["prometheus", "read", "allow"],
  ["prometheus", "glob", "allow"],
  ["prometheus", "grep", "allow"],

  // Read-only consultants.
  ["oracle", "edit", "deny"],
  ["oracle", "subagent", "deny"],
  ["oracle", "shell", "allow"],
  ["oracle", "read", "allow"],
  ["librarian", "edit", "deny"],
  ["librarian", "subagent", "deny"],
  ["librarian", "shell", "allow"],
  ["librarian", "read", "allow"],

  // Explore: search-only, plus the LSP symbols/definitions/references actions.
  ["explore", "edit", "deny"],
  ["explore", "subagent", "deny"],
  ["explore", "read", "allow"],
  ["explore", "glob", "allow"],
  ["explore", "grep", "allow"],
  ["explore", "shell", "allow"],

  // Multimodal-looker: deny `*` first, then allow only `read`.
  ["multimodal-looker", "read", "allow"],
  ["multimodal-looker", "edit", "deny"],
  ["multimodal-looker", "shell", "deny"],
  ["multimodal-looker", "subagent", "deny"],
  ["multimodal-looker", "glob", "deny"],
  ["multimodal-looker", "grep", "deny"],

  // Pre-planning consultant and plan reviewer: read-only on files, nothing else denied.
  ["metis", "edit", "deny"],
  ["metis", "shell", "allow"],
  ["metis", "read", "allow"],
  ["momus", "edit", "deny"],
  ["momus", "shell", "allow"],
  ["momus", "read", "allow"],

  // Leaf executor: works, but never delegates further.
  ["sisyphus-junior", "subagent", "deny"],
  ["sisyphus-junior", "edit", "allow"],
  ["sisyphus-junior", "shell", "allow"],
  ["sisyphus-junior", "read", "allow"],
]

describe("OMO v2 agent permission matrix", () => {
  it("matches the intended policy for every agent and native action", async () => {
    const agents = await registered()
    const failures: string[] = []

    for (const [id, action, expected] of MATRIX) {
      const actual = effectOf(agents, id, action)
      if (actual !== expected) failures.push(`${id}: ${action} -> ${actual} (expected ${expected})`)
    }

    expect(failures).toEqual([])
  })

  it("keeps the prometheus plan boundary resource-scoped", async () => {
    const agents = await registered()

    expect(effectOf(agents, "prometheus", "edit", "src/x.ts")).toBe("deny")
    expect(effectOf(agents, "prometheus", "edit", ".omo/plans/x.md")).toBe("allow")
    expect(effectOf(agents, "prometheus", "edit", "docs/README.md")).toBe("deny")
  })

  it("scopes prometheus subagent delegation to the read-only roster", async () => {
    const agents = await registered()

    // The native `subagent` tool asserts the target agent id as the resource.
    for (const id of ["explore", "librarian", "metis", "momus", "oracle", "multimodal-looker"]) {
      expect([id, effectOf(agents, "prometheus", "subagent", id)]).toEqual([id, "allow"])
    }

    // Implementers stay out, and the blanket deny still covers anything unlisted.
    for (const id of ["sisyphus-junior", "atlas", "hephaestus", "build", "unlisted-agent"]) {
      expect([id, effectOf(agents, "prometheus", "subagent", id)]).toEqual([id, "deny"])
    }
  })

  it("keeps prometheus able to read and run shell while it delegates", async () => {
    const agents = await registered()

    expect(effectOf(agents, "prometheus", "read")).toBe("allow")
    expect(effectOf(agents, "prometheus", "shell")).toBe("allow")
    expect(effectOf(agents, "prometheus", "grep")).toBe("allow")
    expect(effectOf(agents, "prometheus", "glob")).toBe("allow")
  })

  it("keeps the native base secret policy on every agent", async () => {
    const agents = await registered()

    for (const id of OMO_AGENTS) {
      expect([id, effectOf(agents, id, "read", ".env")]).toEqual([id, "ask"])
      expect([id, effectOf(agents, id, "read", ".env.local")]).toEqual([id, "ask"])
      expect([id, effectOf(agents, id, "read", ".env.example")]).toEqual([id, "allow"])
    }
  })
})
