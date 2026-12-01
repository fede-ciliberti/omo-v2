import { registerAgents } from "../../../src/v2/agents"

/**
 * Shared harness for the OMO v2 agent permission contracts.
 *
 * It registers the REAL agent definitions into a fake V2 plugin context, so the
 * tests assert the policy the plugin actually ships instead of a copy of it.
 */

export type Rule = { action: string; resource: string; effect: "allow" | "deny" | "ask" }

export type Agent = {
  id: string
  name?: string
  description?: string
  mode?: string
  system?: string
  hidden?: boolean
  color?: string
  permissions: Rule[]
}

// Mirrors opencode core: `*` = zero or more chars, `?` = one char, whole value.
export function matches(pattern: string, value: string) {
  const source = pattern
    .split("")
    .map((char) => (char === "*" ? ".*" : char === "?" ? "." : char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("")
  return new RegExp(`^${source}$`).test(value)
}

// Mirrors opencode core `Permission.evaluate`: last matching rule wins, default ask.
export function evaluate(action: string, resource: string, rules: readonly Rule[]): Rule {
  return (
    [...rules].reverse().find((rule) => matches(rule.action, action) && matches(rule.resource, resource)) ?? {
      action,
      resource: "*",
      effect: "ask",
    }
  )
}

export function fakeContext(seed: string[]) {
  const agents = new Map<string, Agent>()
  for (const id of seed) agents.set(id, { id, permissions: [] })

  const ctx = {
    agent: {
      transform: async (fn: (editor: unknown) => void) => {
        fn({
          list: () => [...agents.values()],
          get: (id: string) => agents.get(id),
          update: (id: string, mutate: (agent: Agent) => void) => {
            const agent = agents.get(id) ?? { id, permissions: [] }
            mutate(agent)
            agents.set(id, agent)
          },
          default: () => {},
          remove: (id: string) => agents.delete(id),
        })
      },
      list: async () => ({ data: [...agents.values()] }),
    },
    rpc: {
      register: async () => ({ dispose: async () => {} }),
    },
    session: {
      create: async () => ({ id: "ses_test", agent: "sisyphus" }),
      hook: async () => ({ dispose: async () => {} }),
    },
  }

  return { ctx, agents }
}

// Builtin ids the registration touches plus the OMO agent ids.
export const BUILTIN = ["build", "plan", "general", "explore", "title", "summary", "compaction"]
export const OMO_AGENTS = [
  "sisyphus",
  "hephaestus",
  "prometheus",
  "oracle",
  "librarian",
  "explore",
  "multimodal-looker",
  "metis",
  "momus",
  "sisyphus-junior",
]

export async function registered() {
  const { ctx, agents } = fakeContext([...BUILTIN, ...OMO_AGENTS])
  await registerAgents(ctx as never)
  return agents
}
