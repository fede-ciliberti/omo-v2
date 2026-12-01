import type { DeliveryMode } from "./objective"

/**
 * [OMC] Prompt templates for the bridged continuation commands.
 *
 * These are typed string constants, never a runtime read of a markdown file:
 * the plugin command is the single owner of the `start-work`, `ulw-execute`
 * and `stop-continuation` names. The text names the NATIVE contract only -
 * the builtin `/goal` command, `subagent`, `todowrite` and `shell` - plus the
 * boulder registry at `.omo/boulder.json`, which the command bridge writes
 * before the prompt is injected. The worktree path is read from that registry,
 * so no `.omo` tree is ever copied between checkouts.
 */

export type BridgedCommandName = "start-work" | "ulw-execute"

/** Argument surface documented for the user; the bridge parses it before this template runs. */
export const BRIDGED_COMMAND_USAGE: Readonly<Record<BridgedCommandName, string>> = {
  "start-work": "/start-work [plan-name] [--worktree <path>]",
  "ulw-execute": "/ulw-execute [plan-name] [--worktree <path>] [--make-pr] [--ship]",
}

function describeDelivery(delivery: DeliveryMode): string {
  if (delivery === "make-pr") {
    return "`--make-pr`: deliver the work as a pull request from a task-owned worktree and hand off with the PR URL; merge only when the user asks."
  }
  if (delivery === "ship") {
    return "`--ship`: implies `--make-pr`; stay on the job until the PR passes CI and review and is merged."
  }
  return "direct: work in place, no pull request."
}

function describeWorktree(planPath: string): string[] {
  return [
    "- Read `.omo/boulder.json` first. The command bridge already selected this work, wrote `active_plan`, `plan_name`, `session_ids` and `worktree_path`, and set the native goal.",
    `- The plan is ${planPath}. The plan file is the only progress record; never edit \`.omo/boulder.json\` yourself.`,
    "- If `worktree_path` is set, run every `shell` command inside that directory. The bridge wrote the path; do not copy a `.omo` tree between checkouts.",
  ]
}

/**
 * Prompt injected once, right after the bridge sets the native `/goal`.
 * It restates the goal contract in native primitives: `todowrite` for the
 * checklist, `subagent` for delegation, `shell` for commands, and the goal
 * completion observed by the bridge on `session.idle`.
 */
export function buildCommandTemplate(planPath: string, delivery: DeliveryMode): string {
  return [
    `The native goal is set for the plan at ${planPath}. Execute it now.`,
    "",
    "## Native contract",
    "",
    ...describeWorktree(planPath),
    "- `/goal` owns the objective. Read it with `/goal` when unsure what was asked; do not create a second goal store.",
    "- Register every plan checkbox with `todowrite` before starting work: one top-level checkbox is one unit of work. Mark an item `in_progress` when it starts and `completed` the moment its verification passes. `todowrite` requires the host opt-in (`experimental.todo: true` in `opencode.json`, or `OPENCODE_FLAGS=todo`); when the tool is absent, say so instead of simulating a tracker.",
    "- Delegate implementation with `subagent`, one worker per independent unit; run tooling with `shell`.",
    `- Delivery mode: ${describeDelivery(delivery)}.`,
    "",
    "## Execution loop",
    "",
    "1. Read the full plan file, including the Final Verification Wave.",
    "2. Break the next unchecked top-level checkbox into implementation-sized sub-steps and register them with `todowrite`.",
    "3. Dispatch the independent sub-steps in one `subagent` burst, verify each result yourself, then flip the checkbox.",
    "4. Repeat until every top-level checkbox is `[x]` and the final wave has approved.",
    "",
    "## Completion",
    "",
    "- Do not mark done until every top-level checkbox is `[x]` and the final wave approves.",
    "- When the goal reports complete and the checklist has no open box, the bridge completes the boulder work and clears the goal on `session.idle`; a leftover open checkbox means it does nothing and the work keeps going.",
    "- Stop at any time with `/stop-continuation`: it clears the goal, interrupts the session and pauses the boulder work.",
  ].join("\n")
}

/** Behaviour of `stop-continuation`, kept as text because the stop path never prompts. */
export const STOP_CONTINUATION_TEXT: string = [
  "Stop the continuation for this session:",
  "",
  "1. `/goal clear` clears the native goal.",
  "2. The session is interrupted with `resume: false`, so no turn is queued.",
  "3. `.omo/boulder.json` marks the active work `paused`, so a later `/start-work` or `/ulw-execute` resumes it from the plan checkboxes.",
  "",
  "Nothing runs on idle while the goal is cleared; continue manually when ready.",
].join("\n")
