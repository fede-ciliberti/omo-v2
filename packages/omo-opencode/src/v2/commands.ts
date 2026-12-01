import { existsSync, readFileSync, readdirSync } from "node:fs"
import { basename, join, resolve } from "node:path"

import {
  addBoulderWork,
  appendSessionIdForWork,
  clearBoulderState,
  completeBoulder,
  createBoulderState,
  findPrometheusPlans,
  getActiveWorks,
  getPlanChecklist,
  getWorkByPlanName,
  getWorkForSession,
  isStructuredTaskRow,
  readBoulderState,
  resolveBoulderPlanPathForWork,
  selectActiveWork,
  writeBoulderState,
  type BoulderState,
} from "@oh-my-opencode/boulder-state"
import { Plugin } from "@opencode/plugin"
import { z } from "zod"

import { buildGoalObjective, type DeliveryMode } from "./commands/objective"
import { buildCommandTemplate } from "./commands/templates"
import { resolveContentDirs } from "./content-root"

/**
 * [OMC] v2 goal + boulder command bridge.
 *
 * Registers `start-work`, `ulw-execute` and `stop-continuation` as plugin
 * commands. The bridge is the SINGLE writer of `.omo/boulder.json`: the agent
 * only ever edits the plan file. Starting a command selects or creates the
 * boulder work, switches the session to `atlas`, sets the NATIVE goal through
 * the builtin `goal` command and re-prompts the session once. Stopping clears
 * the goal, interrupts the session and pauses the boulder work.
 *
 * Completion is observed from the turn-completion event of the running host:
 * `session.execution.succeeded` on the V2 runtime (which does not emit
 * `session.idle`), falling back to `session.idle` where the host still
 * delivers it. When the native goal reports `complete` AND every top-level plan
 * checkbox is `[x]` AND the final verification wave approves, the bridge
 * completes the boulder work and clears the goal. An open checkbox means the
 * bridge does nothing.
 */

// ---------------------------------------------------------------------------
// Types derived from the V2 plugin Context (no @opencode/schema runtime import)
// ---------------------------------------------------------------------------

type PluginContext = Parameters<Parameters<typeof Plugin.define>[0]["setup"]>[0]
type CommandEditor = Parameters<Parameters<PluginContext["command"]["transform"]>[0]>[0]
type CommandDefinition = Parameters<CommandEditor["add"]>[0]
type CommandInvocation = Parameters<CommandDefinition["execute"]>[0]
type BridgeEvent = { readonly type: string; readonly data?: unknown }

const ATLAS_AGENT = "atlas"
const GOAL_COMMAND = "goal"
const GOAL_CLEAR_TEXT = "clear"

/**
 * Events that mark a finished turn. The V2 runtime emits
 * `session.execution.succeeded` and never `session.idle`, so both names are
 * accepted: completion stays idempotent on every successful turn.
 */
const COMPLETION_EVENT_TYPES = new Set(["session.execution.succeeded", "session.idle"])

const goalGetDefinition = {
  id: "opencode.goal",
  methods: {
    get: {
      input: z.object({ sessionID: z.string() }),
      output: z.unknown(),
    },
  },
  events: {},
} as const

// ---------------------------------------------------------------------------
// Argument parsing
// ---------------------------------------------------------------------------

export type ParsedArguments = {
  readonly planName?: string
  readonly worktreePath?: string
  readonly delivery: DeliveryMode
}

export function parseCommandArguments(commandName: string, text: string): ParsedArguments {
  const tokens = text.split(/\s+/).filter((token) => token.length > 0)
  let planName: string | undefined
  let worktreePath: string | undefined
  let delivery: DeliveryMode = "direct"

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? ""
    if (index === 0 && (token === `/${commandName}` || token === commandName)) {
      continue
    }
    if (token === "--make-pr") {
      delivery = "make-pr"
      continue
    }
    if (token === "--ship") {
      delivery = "ship"
      continue
    }
    if (token === "--worktree") {
      const value = tokens[index + 1]
      if (value !== undefined) {
        worktreePath = value
        index += 1
      }
      continue
    }
    if (token.startsWith("--worktree=")) {
      worktreePath = token.slice("--worktree=".length)
      continue
    }
    if (token.startsWith("--")) {
      continue
    }
    if (planName === undefined) {
      planName = token
    }
  }

  return {
    ...(planName !== undefined ? { planName } : {}),
    ...(worktreePath !== undefined ? { worktreePath } : {}),
    delivery,
  }
}

// ---------------------------------------------------------------------------
// Plan selection
// ---------------------------------------------------------------------------

type PlanSelection = { readonly planPath: string; readonly planName: string }

function planCandidates(directory: string, worktreePath?: string): string[] {
  const fromDirectory = findPrometheusPlans(directory)
  const fromWorktree = worktreePath !== undefined ? findPrometheusPlans(worktreePath) : []
  return [...new Set([...fromDirectory, ...fromWorktree])]
}

function listPlanNames(plans: readonly string[]): string {
  if (plans.length === 0) {
    return "(none)"
  }
  return plans.map((plan) => basename(plan)).join(", ")
}

function matchesPlanName(planPath: string, query: string): boolean {
  const planName = basename(planPath, ".md")
  return planName === query || planName.toLowerCase().includes(query.toLowerCase())
}

function selectPlan(directory: string, parsed: ParsedArguments): PlanSelection {
  const plans = planCandidates(directory, parsed.worktreePath)

  if (parsed.planName !== undefined) {
    const query = parsed.planName
    const matches = plans.filter((plan) => matchesPlanName(plan, query))
    if (matches.length === 0) {
      throw new Error(`No plan selected: no plan matches "${query}". Available plans: ${listPlanNames(plans)}`)
    }
    if (matches.length > 1) {
      throw new Error(
        `No plan selected: "${query}" is ambiguous (${listPlanNames(matches)}). Name a single plan.`,
      )
    }
    const planPath = matches[0] ?? ""
    return { planPath, planName: basename(planPath, ".md") }
  }

  const activeWorks = getActiveWorks(directory)
  if (activeWorks.length > 1) {
    throw new Error(
      `No plan selected: ${activeWorks.length} active boulder works (${activeWorks
        .map((work) => work.plan_name)
        .join(", ")}). Name the plan to resume.`,
    )
  }
  const activeWork = activeWorks[0]
  if (activeWork !== undefined && readBoulderState(directory) !== null) {
    const planPath = resolveBoulderPlanPathForWork(directory, activeWork)
    if (existsSync(planPath)) {
      return { planPath, planName: activeWork.plan_name }
    }
  }

  if (plans.length === 0) {
    throw new Error("No plan selected: no plan files exist under .omo/plans.")
  }
  if (plans.length > 1) {
    throw new Error(`No plan selected: ${plans.length} plans available (${listPlanNames(plans)}). Name one.`)
  }
  const planPath = plans[0] ?? ""
  return { planPath, planName: basename(planPath, ".md") }
}

// ---------------------------------------------------------------------------
// Boulder state writes
// ---------------------------------------------------------------------------

function isSelectableWork(work: { readonly status?: string } | null): boolean {
  return work !== null && work.status !== "completed" && work.status !== "abandoned"
}

function recordBoulderWork(
  directory: string,
  planPath: string,
  sessionID: string,
  worktreePath?: string,
): { readonly workId: string; readonly previous: BoulderState | null } {
  const planName = basename(planPath, ".md")
  const previous = readBoulderState(directory)
  const existing = getWorkByPlanName(
    directory,
    planName,
    worktreePath !== undefined ? { worktreePath } : undefined,
  )

  if (existing !== null && isSelectableWork(existing)) {
    appendSessionIdForWork(directory, existing.work_id, sessionID)
  } else if (previous === null) {
    writeBoulderState(directory, createBoulderState(planPath, sessionID, ATLAS_AGENT, worktreePath))
  } else {
    addBoulderWork(directory, {
      planPath,
      sessionId: sessionID,
      agent: ATLAS_AGENT,
      ...(worktreePath !== undefined ? { worktreePath } : {}),
    })
  }

  const recorded = getWorkByPlanName(
    directory,
    planName,
    worktreePath !== undefined ? { worktreePath } : undefined,
  )
  if (recorded === null) {
    throw new Error(`Cannot write .omo/boulder.json for plan ${planPath}.`)
  }

  selectActiveWork(directory, recorded.work_id)

  const state = readBoulderState(directory)
  const workId = state?.active_work_id ?? recorded.work_id
  return { workId, previous }
}

function restoreBoulder(directory: string, previous: BoulderState | null): void {
  if (previous === null) {
    clearBoulderState(directory)
    return
  }
  writeBoulderState(directory, previous)
}

function pauseActiveWork(directory: string, sessionID: string): void {
  const state = readBoulderState(directory)
  if (state === null) {
    return
  }
  const updatedAt = new Date().toISOString()
  if (state.works === undefined) {
    writeBoulderState(directory, { ...state, status: "paused", updated_at: updatedAt })
    return
  }
  const fromSession = getWorkForSession(directory, sessionID)
  const activeWorkId = state.active_work_id
  const fromActive =
    activeWorkId !== undefined && state.works !== undefined ? state.works[activeWorkId] : undefined
  const work = fromSession ?? fromActive
  if (work === undefined) {
    return
  }
  if (work.status === "completed" || work.status === "abandoned") {
    return
  }

  const nextWork = { ...work, status: "paused" as const, updated_at: updatedAt }
  const works = { ...state.works, [work.work_id]: nextWork }
  writeBoulderState(directory, {
    ...state,
    works,
    updated_at: updatedAt,
    ...(state.active_work_id === work.work_id ? { status: "paused" as const } : {}),
  })
}

// ---------------------------------------------------------------------------
// Goal payload (defensive: flat goal object or `{ goal }` envelope)
// ---------------------------------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null
  }
  return value as Record<string, unknown>
}

export function extractGoalStatus(payload: unknown): string | null {
  const record = asRecord(payload)
  if (record === null) {
    return null
  }
  const nested = asRecord(record.goal) ?? record
  const status = nested.status
  return typeof status === "string" ? status : null
}

// ---------------------------------------------------------------------------
// Completion transition
// ---------------------------------------------------------------------------

/** Final wave approved: every F-row under the section is `[x]`; no section means nothing to approve. */
export function isFinalWaveApproved(planPath: string): boolean {
  if (!existsSync(planPath)) {
    return false
  }

  let inFinalWave = false
  let sawSection = false
  let rows = 0

  for (const line of readFileSync(planPath, "utf-8").split(/\r?\n/)) {
    if (/^#{1,2}(?:[ \t]+|$)/.test(line)) {
      inFinalWave = /^##[ \t]+Final Verification Wave(?:[ \t]+#+)?[ \t]*$/i.test(line)
      sawSection = sawSection || inFinalWave
      continue
    }
    if (!inFinalWave || !isStructuredTaskRow(line, "final-wave")) {
      continue
    }
    rows += 1
    if (!/^[-*][ \t]*\[[ \t]*[xX][ \t]*\][ \t]/.test(line)) {
      return false
    }
  }

  if (!sawSection) {
    return true
  }
  return rows > 0
}

// ---------------------------------------------------------------------------
// Packaged content commands (task 36)
// ---------------------------------------------------------------------------

/**
 * The canonical project commands live in `.agents/command` and are copied to
 * `dist/content/commands` at build time. They are registered alongside the
 * bridge commands (which keep their executor) so an installed plugin exposes
 * them without a consumer project `.agents` tree; a consumer project command of
 * the same name still wins.
 */

export type CommandFrontmatter = {
  readonly description?: string
  readonly argumentHint?: string
}

export type ContentCommand = {
  readonly name: string
  readonly description?: string
  readonly argumentHint?: string
  readonly template: string
}

function unquote(value: string): string {
  const trimmed = value.trim()
  const quoted =
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'")))
  return quoted ? trimmed.slice(1, -1) : trimmed
}

/** Parse the single-line `description` and `argument-hint` frontmatter fields. */
export function parseCommandFrontmatter(content: string): CommandFrontmatter {
  const lines = content.split(/\r?\n/)
  if (lines[0] !== "---") return {}
  const endIndex = lines.indexOf("---", 1)
  if (endIndex === -1) return {}

  let description: string | undefined
  let argumentHint: string | undefined
  for (const line of lines.slice(1, endIndex)) {
    if (line.startsWith("description:")) {
      description = unquote(line.slice("description:".length))
    } else if (line.startsWith("argument-hint:")) {
      argumentHint = unquote(line.slice("argument-hint:".length))
    }
  }

  return {
    ...(description !== undefined ? { description } : {}),
    ...(argumentHint !== undefined ? { argumentHint } : {}),
  }
}

/**
 * Extract the `<command-instruction>` body — the prompt template the executor
 * sends. Falls back to the whole document body when the tag is absent.
 */
export function extractCommandInstruction(content: string): string {
  const match = /<command-instruction>([\s\S]*?)<\/command-instruction>/.exec(content)
  if (match !== null) {
    return (match[1] ?? "").trim()
  }
  const lines = content.split(/\r?\n/)
  const endIndex = lines[0] === "---" ? lines.indexOf("---", 1) : -1
  return (endIndex === -1 ? content : lines.slice(endIndex + 1).join("\n")).trim()
}

/** Read every `*.md` command file from a directory (missing dir yields no commands). */
export function readContentCommands(dir: string): ContentCommand[] {
  if (!existsSync(dir)) return []

  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return []
  }

  const commands: ContentCommand[] = []
  for (const entry of [...entries].sort()) {
    if (!entry.endsWith(".md")) continue
    let content: string
    try {
      content = readFileSync(join(dir, entry), "utf8")
    } catch {
      continue
    }
    const template = extractCommandInstruction(content)
    if (template === "") continue
    const frontmatter = parseCommandFrontmatter(content)
    commands.push({
      name: basename(entry, ".md"),
      ...(frontmatter.description !== undefined ? { description: frontmatter.description } : {}),
      ...(frontmatter.argumentHint !== undefined ? { argumentHint: frontmatter.argumentHint } : {}),
      template,
    })
  }

  return commands
}

/**
 * Command names already registered by the native catalog or a project/user
 * tree. Used so a consumer command of the same name is never overridden.
 */
async function existingCommandNames(ctx: PluginContext, directory: string): Promise<Set<string>> {
  const list = ctx.command?.list
  if (typeof list !== "function") return new Set()
  try {
    const output = await list.call(ctx.command, { location: { directory } })
    return new Set(output.data.map((command) => command.name))
  } catch {
    return new Set()
  }
}

function contentCommandDefinitions(
  ctx: PluginContext,
  directory: string,
  contentRoot: string | undefined,
  taken: ReadonlySet<string>,
): CommandDefinition[] {
  const defined = new Set<string>(taken)
  const definitions: CommandDefinition[] = []

  const dirs = resolveContentDirs("commands", {
    projectDirectory: directory,
    ...(contentRoot !== undefined ? { contentRoot } : {}),
  })
  for (const dir of dirs) {
    for (const command of readContentCommands(dir)) {
      if (defined.has(command.name)) continue
      defined.add(command.name)
      definitions.push({
        name: command.name,
        ...(command.description !== undefined ? { description: command.description } : {}),
        execute: async (input) => {
          const text = command.template.replaceAll("$ARGUMENTS", input.prompt.text)
          await ctx.session.prompt({ sessionID: input.sessionID, text, delivery: input.delivery })
        },
      })
    }
  }

  return definitions
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

const BRIDGE_COMMAND_NAMES = ["start-work", "ulw-execute", "stop-continuation"] as const

export async function registerCommands(
  ctx: PluginContext,
  options: { readonly contentRoot?: string } = {},
): Promise<() => Promise<void>> {
  const directory = ctx.location.directory
  const bridgedSessions = new Set<string>()
  const controller = new AbortController()

  async function handleIdle(sessionID: string): Promise<void> {
    if (!bridgedSessions.has(sessionID)) {
      return
    }

    const payload: unknown = await ctx.rpc(goalGetDefinition).get({ sessionID })
    if (extractGoalStatus(payload) !== "complete") {
      return
    }

    const work = getWorkForSession(directory, sessionID)
    if (work === null || work.status === "completed" || work.status === "abandoned") {
      return
    }

    const planPath = resolveBoulderPlanPathForWork(directory, work)
    const checklist = getPlanChecklist(planPath)
    if (checklist.total === 0 || checklist.remaining > 0) {
      return
    }
    if (!isFinalWaveApproved(planPath)) {
      return
    }

    completeBoulder(directory, work.work_id)
    await ctx.session.command({ sessionID, name: GOAL_COMMAND, text: GOAL_CLEAR_TEXT })
  }

  async function startCommand(commandName: string, input: CommandInvocation): Promise<void> {
    const sessionID = input.sessionID
    const parsed = parseCommandArguments(commandName, input.prompt.text)
    const selection = selectPlan(directory, parsed)
    const planPath = resolve(selection.planPath)
    const goal = buildGoalObjective(planPath, parsed.delivery, { allowComplete: true })
    if (!goal.ok) {
      throw new Error(goal.error)
    }
    const objective = goal.objective
    const { previous } = recordBoulderWork(directory, planPath, sessionID, parsed.worktreePath)

    try {
      await ctx.session.switchAgent({ sessionID, agent: ATLAS_AGENT })
    } catch (error) {
      restoreBoulder(directory, previous)
      throw new Error(`Switch to ${ATLAS_AGENT} failed: ${describeError(error)}`)
    }

    try {
      await ctx.session.command({ sessionID, name: GOAL_COMMAND, text: objective })
    } catch (error) {
      restoreBoulder(directory, previous)
      throw new Error(`Run /goal <objective> manually: ${describeError(error)}`)
    }

    await ctx.session.prompt({
      sessionID,
      text: buildCommandTemplate(planPath, parsed.delivery),
      delivery: input.delivery,
    })
    bridgedSessions.add(sessionID)
  }

  async function stopCommand(input: CommandInvocation): Promise<void> {
    const sessionID = input.sessionID
    await ctx.session.command({ sessionID, name: GOAL_COMMAND, text: GOAL_CLEAR_TEXT })
    await ctx.session.interrupt({ sessionID, resume: false })
    pauseActiveWork(directory, sessionID)
    bridgedSessions.delete(sessionID)
  }

  const definitions: CommandDefinition[] = [
    {
      name: "start-work",
      description: "Start or resume an atlas work session from a plan, bridged to the native /goal.",
      execute: (input) => startCommand("start-work", input),
    },
    {
      name: "ulw-execute",
      description: "Execute a plan under the native /goal with the atlas agent.",
      execute: (input) => startCommand("ulw-execute", input),
    },
    {
      name: "stop-continuation",
      description: "Clear the native /goal, interrupt the session and pause the boulder work.",
      execute: (input) => stopCommand(input),
    },
  ]

  // The bridge commands keep their executor; packaged project commands are added
  // after them and never shadow a name the native catalog or a project already has.
  const taken = await existingCommandNames(ctx, directory)
  for (const name of BRIDGE_COMMAND_NAMES) taken.add(name)
  definitions.push(...contentCommandDefinitions(ctx, directory, options.contentRoot, taken))

  const registration = await ctx.command.transform((editor) => {
    for (const definition of definitions) {
      editor.add(definition)
    }
  })

  const idleLoop = (async () => {
    const events: AsyncIterable<BridgeEvent> = ctx.event.subscribe({ signal: controller.signal })
    try {
      for await (const event of events) {
        if (!COMPLETION_EVENT_TYPES.has(event.type)) {
          continue
        }
        const sessionID = readEventSessionId(event)
        if (sessionID === null) {
          continue
        }
        try {
          await handleIdle(sessionID)
        } catch (error) {
          console.error("[OMC] v2 command bridge idle handling failed:", error)
        }
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return
      }
      console.error("[OMC] v2 command bridge idle loop failed:", error)
    }
  })()

  return async () => {
    controller.abort()
    await idleLoop
    await registration.dispose()
  }
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

function readEventSessionId(event: BridgeEvent): string | null {
  const data = asRecord(event.data)
  const sessionID = data?.sessionID ?? data?.sessionId
  return typeof sessionID === "string" ? sessionID : null
}
