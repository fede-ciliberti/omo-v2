import { existsSync } from "node:fs"
import { resolve } from "node:path"

import {
  getPlanChecklist,
  getPlanProgress,
  readBoulderState,
  resolveBoulderPlanPath,
} from "@oh-my-opencode/boulder-state"

/**
 * [OMC] Native goal objective derived from the plan checklist.
 *
 * The plan file is the ONLY source of truth for progress: the objective is
 * rendered from `getPlanChecklist`/`getPlanProgress`, never from a second
 * parse of the markdown. The builder rejects a missing plan, a plan with no
 * `## TODOs` checklist and an already complete plan, so a session never starts
 * on a goal it cannot finish.
 */

export type DeliveryMode = "direct" | "make-pr" | "ship"

export type GoalObjective =
  | { readonly ok: true; readonly objective: string }
  | { readonly ok: false; readonly error: string }

export type ObjectiveOptions = {
  /**
   * The command bridge resumes a plan it may find fully checked (it owns the
   * completion transition), so it opts out of the `already complete` rejection.
   */
  readonly allowComplete?: boolean
}

export function deliveryToken(delivery: DeliveryMode): string {
  if (delivery === "make-pr") {
    return "--make-pr"
  }
  if (delivery === "ship") {
    return "--ship"
  }
  return "direct"
}

/**
 * The delivery mode is spelled differently per surface: the goal objective
 * states it as a rule, the execution template explains the contract. One table
 * so the two surfaces cannot drift apart.
 */
type DeliverySurface = "objective" | "template"

const DELIVERY_TEXT: Record<DeliverySurface, Record<DeliveryMode, string>> = {
  objective: {
    direct: "direct (work in place, no PR)",
    "make-pr": "--make-pr (open a PR and work it until merged)",
    ship: "--ship (open a PR, verify and ship it)",
  },
  template: {
    direct: "direct: work in place, no pull request.",
    "make-pr":
      "`--make-pr`: deliver the work as a pull request from a task-owned worktree and hand off with the PR URL; merge only when the user asks.",
    ship: "`--ship`: implies `--make-pr`; stay on the job until the PR passes CI and review and is merged.",
  },
}

export function describeDelivery(delivery: DeliveryMode, surface: DeliverySurface = "objective"): string {
  return DELIVERY_TEXT[surface][delivery]
}

/** Absolute plan path of the active boulder work, or `null` without a state file. */
export function resolveActiveObjectivePlanPath(directory: string): string | null {
  const state = readBoulderState(directory)
  if (state === null) {
    return null
  }
  return resolveBoulderPlanPath(directory, state)
}

export function buildGoalObjective(
  planPath: string,
  delivery: DeliveryMode,
  options: ObjectiveOptions = {},
): GoalObjective {
  const absolutePlanPath = resolve(planPath)

  if (!existsSync(absolutePlanPath)) {
    return { ok: false, error: `plan not found: no plan file at ${absolutePlanPath}` }
  }

  const checklist = getPlanChecklist(absolutePlanPath)
  if (checklist.total === 0) {
    return {
      ok: false,
      error: `plan has no ## TODOs checklist: ${absolutePlanPath} lists no top-level checkbox. Add a "## TODOs" section with top-level checkboxes.`,
    }
  }

  const progress = getPlanProgress(absolutePlanPath)
  if (progress.isComplete && options.allowComplete !== true) {
    return {
      ok: false,
      error: `plan already complete: ${absolutePlanPath} has no open top-level checkbox`,
    }
  }

  return { ok: true, objective: renderObjective(absolutePlanPath, delivery, checklist) }
}

function renderObjective(
  absolutePlanPath: string,
  delivery: DeliveryMode,
  checklist: { readonly completed: number; readonly total: number },
): string {
  return [
    `Deliver the plan at ${absolutePlanPath}.`,
    "",
    "Rules:",
    "- One top-level checkbox is one unit of work: execute it, verify it, then mark it done.",
    "- Update only the plan file. The command bridge is the single writer of .omo/boulder.json.",
    `- Delivery mode: ${describeDelivery(delivery)}.`,
    "- The Final Verification Wave must run and approve before the plan counts as delivered.",
    `- Progress source: ${checklist.completed}/${checklist.total} top-level checkboxes are [x] in the plan file.`,
    "",
    "Completion audit: do not mark done until every top-level checkbox is [x] and the final wave approves.",
  ].join("\n")
}
