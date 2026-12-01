import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { createBoulderState, writeBoulderState } from "@oh-my-opencode/boulder-state"
import {
  buildGoalObjective,
  deliveryToken,
  resolveActiveObjectivePlanPath,
  type DeliveryMode,
} from "./objective"

const DELIVERY_MODES: readonly DeliveryMode[] = ["direct", "make-pr", "ship"]

const DELIVERY_TOKENS: Record<DeliveryMode, string> = {
  direct: "direct",
  "make-pr": "--make-pr",
  ship: "--ship",
}

const OPEN_PLAN = [
  "## TODOs",
  "",
  "- [x] 1. First task",
  "- [ ] 2. Second task",
  "",
  "## Final Verification Wave",
  "",
  "- [ ] F1. Final audit",
  "",
].join("\n")

const COMPLETE_PLAN = [
  "## TODOs",
  "",
  "- [x] 1. First task",
  "- [x] 2. Second task",
  "",
  "## Final Verification Wave",
  "",
  "- [x] F1. Final audit",
  "",
].join("\n")

const NO_TODOS_PLAN = ["# A plan without a checklist", "", "Just prose, no top-level checkbox.", ""].join(
  "\n",
)

const tempDirs: string[] = []

function makeTempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "omo-objective-"))
  tempDirs.push(directory)
  return directory
}

function createPlan(directory: string, body: string, name = "plan"): string {
  const plansDir = join(directory, ".omo", "plans")
  mkdirSync(plansDir, { recursive: true })
  const planPath = join(plansDir, `${name}.md`)
  writeFileSync(planPath, body, "utf-8")
  return planPath
}

function requireObjective(planPath: string, delivery: DeliveryMode): string {
  const result = buildGoalObjective(planPath, delivery)
  if (!result.ok) {
    throw new Error(`expected an objective, got: ${result.error}`)
  }
  return result.objective
}

afterEach(() => {
  for (const directory of tempDirs.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe("buildGoalObjective", () => {
  for (const delivery of DELIVERY_MODES) {
    test(`#given an open plan #when the objective renders for ${delivery} #then it carries the path, the rules, the final wave and the delivery token`, () => {
      // given
      const directory = makeTempDirectory()
      const planPath = createPlan(directory, OPEN_PLAN)

      // when
      const objective = requireObjective(planPath, delivery)

      // then
      expect(objective).toContain(resolve(planPath))
      expect(objective).toContain("One top-level checkbox is one unit of work")
      expect(objective).toContain("Final Verification Wave must run and approve")
      expect(objective).toContain("Delivery mode:")
      expect(objective).toContain(DELIVERY_TOKENS[delivery])
      expect(objective).toContain(
        "do not mark done until every top-level checkbox is [x] and the final wave approves",
      )
      expect(deliveryToken(delivery)).toBe(DELIVERY_TOKENS[delivery])
    })
  }

  test("#given a relative plan path #when the objective renders #then the plan path is absolute", () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, OPEN_PLAN)
    const previousCwd = process.cwd()
    let objective = ""

    // when
    try {
      process.chdir(directory)
      objective = requireObjective(join(".omo", "plans", "plan.md"), "direct")
    } finally {
      process.chdir(previousCwd)
    }

    // then
    expect(objective).toContain(resolve(planPath))
    expect(objective).not.toContain("Deliver the plan at .omo/plans/plan.md")
  })

  test("#given an already complete plan #when the objective renders #then it returns the already complete error", () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, COMPLETE_PLAN)

    // when
    const result = buildGoalObjective(planPath, "direct")

    // then
    expect(result.ok).toBe(false)
    if (result.ok) {
      return
    }
    expect(result.error).toContain("already complete")
    expect(result.error).toContain(resolve(planPath))
  })

  test("#given a complete plan and the bridge leniency #when the objective renders #then it still renders", () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, COMPLETE_PLAN)

    // when
    const result = buildGoalObjective(planPath, "direct", { allowComplete: true })

    // then
    expect(result.ok).toBe(true)
  })

  test("#given a plan file that does not exist #when the objective renders #then it returns the plan not found error", () => {
    // given
    const directory = makeTempDirectory()
    const planPath = join(directory, ".omo", "plans", "absent.md")

    // when
    const result = buildGoalObjective(planPath, "direct")

    // then
    expect(result.ok).toBe(false)
    if (result.ok) {
      return
    }
    expect(result.error).toContain("plan not found")
    expect(result.error).toContain(resolve(planPath))
  })

  test("#given a plan with no ## TODOs #when the objective renders #then it returns the missing checklist error", () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, NO_TODOS_PLAN)

    // when
    const result = buildGoalObjective(planPath, "direct")

    // then
    expect(result.ok).toBe(false)
    if (result.ok) {
      return
    }
    expect(result.error).toContain("## TODOs")
    expect(result.error).toContain(resolve(planPath))
  })
})

describe("resolveActiveObjectivePlanPath", () => {
  test("#given an active boulder work #when the plan path resolves #then it is the absolute plan path", () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, OPEN_PLAN)

    // when
    writeBoulderState(directory, createBoulderState(planPath, "ses_objective"))

    // then
    expect(resolveActiveObjectivePlanPath(directory)).toBe(resolve(planPath))
  })

  test("#given no boulder state #when the plan path resolves #then it is null", () => {
    // given
    const directory = makeTempDirectory()

    // when
    const planPath = resolveActiveObjectivePlanPath(directory)

    // then
    expect(planPath).toBeNull()
  })
})
