import { describe, expect, test } from "bun:test"
import { PROMETHEUS_PERMISSIONS, type PermissionRule } from "./agents"

type Effect = PermissionRule["effect"]

/**
 * Minimal stand-in for the native permission evaluator: iterate the rules in
 * declaration order and keep the LAST rule whose action matches the requested
 * action (or is the `*` catch-all) and whose resource glob matches. Falling
 * through to the end means the native default `ask`.
 *
 * Glob support is deliberately small: `*` matches within one path segment and
 * `**` matches any suffix, which is what the plan-boundary rules need.
 */
function evaluate(rules: readonly PermissionRule[], action: string, resource: string): Effect {
  let result: Effect = "ask"
  for (const rule of rules) {
    if (rule.action !== action && rule.action !== "*") continue
    if (!matchesResource(rule.resource, resource)) continue
    result = rule.effect
  }
  return result
}

function matchesResource(pattern: string, resource: string): boolean {
  if (pattern === "*") return true
  if (pattern === resource) return true
  const segments = pattern.split("/")
  const target = resource.split("/")

  const matchFrom = (patternIndex: number, targetIndex: number): boolean => {
    if (patternIndex === segments.length) return targetIndex === target.length
    const segment = segments[patternIndex]
    if (segment === "**") {
      for (let skip = targetIndex; skip <= target.length; skip += 1) {
        if (matchFrom(patternIndex + 1, skip)) return true
      }
      return false
    }
    if (targetIndex === target.length) return false
    return segmentMatches(segment, target[targetIndex]) && matchFrom(patternIndex + 1, targetIndex + 1)
  }

  return matchFrom(0, 0)
}

function segmentMatches(pattern: string, value: string): boolean {
  if (pattern === "*") return true
  if (!pattern.includes("*")) return pattern === value
  const escaped = pattern
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join("[^/]*")
  return new RegExp(`^${escaped}$`).test(value)
}

describe("prometheus native permissions", () => {
  describe("#given the exported PROMETHEUS_PERMISSIONS rules", () => {
    describe("#when an edit targets source code", () => {
      test("#then it is denied", () => {
        expect(evaluate(PROMETHEUS_PERMISSIONS, "edit", "src/x.ts")).toBe("deny")
      })
    })

    describe("#when an edit targets a plan artifact", () => {
      test("#then it is allowed", () => {
        expect(evaluate(PROMETHEUS_PERMISSIONS, "edit", ".omo/plans/x.md")).toBe("allow")
      })
    })

    describe("#when it delegates to another agent", () => {
      test("#then subagent is denied", () => {
        expect(evaluate(PROMETHEUS_PERMISSIONS, "subagent", "*")).toBe("deny")
      })
    })

    describe("#when it reads files", () => {
      test("#then the env template is allowed", () => {
        expect(evaluate(PROMETHEUS_PERMISSIONS, "read", ".env.example")).toBe("allow")
      })

      test("#then a concrete env file asks", () => {
        expect(evaluate(PROMETHEUS_PERMISSIONS, "read", ".env.local")).toBe("ask")
      })

      test("#then ordinary source is allowed", () => {
        expect(evaluate(PROMETHEUS_PERMISSIONS, "read", "src/x.ts")).toBe("allow")
      })
    })

    describe("#when it runs a shell command", () => {
      test("#then shell is allowed", () => {
        expect(evaluate(PROMETHEUS_PERMISSIONS, "shell", "*")).toBe("allow")
      })
    })
  })
})
