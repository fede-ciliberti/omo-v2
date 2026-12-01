import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { normalizeSessionId, readBoulderState } from "@oh-my-opencode/boulder-state"
import { registerCommands } from "./commands"

type GoalCall = { readonly sessionID: string; readonly name: string; readonly text: string }
type AgentCall = { readonly sessionID: string; readonly agent: string }
type PromptCall = { readonly sessionID: string; readonly text: string; readonly delivery?: string }
type InterruptCall = { readonly sessionID: string; readonly resume?: boolean }
type BridgeEvent = { readonly type: string; readonly data?: unknown }
type CommandInput = {
  readonly sessionID: string
  readonly prompt: { readonly text: string }
  readonly delivery: "steer" | "queue"
}
type CommandLike = { readonly execute: (input: CommandInput) => Promise<void> }

function createEventStream() {
  const queue: BridgeEvent[] = []
  let pending: ((result: IteratorResult<BridgeEvent>) => void) | null = null
  let closed = false

  function settle(): void {
    if (pending !== null) {
      const resolve = pending
      pending = null
      resolve({ done: true, value: undefined })
    }
  }

  return {
    push(event: BridgeEvent): void {
      if (closed) {
        return
      }
      if (pending !== null) {
        const resolve = pending
        pending = null
        resolve({ done: false, value: event })
        return
      }
      queue.push(event)
    },
    stream(signal?: AbortSignal): AsyncIterable<BridgeEvent> {
      signal?.addEventListener("abort", () => {
        closed = true
        settle()
      })
      return {
        [Symbol.asyncIterator]() {
          return {
            next(): Promise<IteratorResult<BridgeEvent>> {
              const queued = queue.shift()
              if (queued !== undefined) {
                return Promise.resolve({ done: false, value: queued })
              }
              if (closed) {
                return Promise.resolve({ done: true, value: undefined })
              }
              return new Promise<IteratorResult<BridgeEvent>>((resolve) => {
                pending = resolve
              })
            },
          }
        },
      }
    },
  }
}

function makeContext(directory: string, stream: ReturnType<typeof createEventStream>) {
  const commands = new Map<string, CommandLike>()
  const calls = {
    command: [] as GoalCall[],
    switchAgent: [] as AgentCall[],
    prompt: [] as PromptCall[],
    interrupt: [] as InterruptCall[],
    goalGet: [] as Array<{ readonly sessionID: string }>,
  }
  const state = {
    rejectCommandWith: undefined as Error | undefined,
    goalPayload: undefined as unknown,
  }

  const ctx = {
    location: { directory },
    command: {
      transform: async (callback: (editor: { add: (definition: CommandLike & { name: string }) => void }) => void) => {
        callback({
          add: (definition) => {
            commands.set(definition.name, definition)
          },
        })
        return { dispose: async () => {} }
      },
    },
    session: {
      switchAgent: async (input: AgentCall) => {
        calls.switchAgent.push(input)
      },
      command: async (input: GoalCall) => {
        calls.command.push(input)
        if (state.rejectCommandWith !== undefined) {
          throw state.rejectCommandWith
        }
      },
      prompt: async (input: PromptCall) => {
        calls.prompt.push(input)
      },
      interrupt: async (input: InterruptCall) => {
        calls.interrupt.push(input)
      },
    },
    rpc: (_definition: unknown) => ({
      get: async (input: { readonly sessionID: string }) => {
        calls.goalGet.push(input)
        return state.goalPayload
      },
    }),
    event: {
      subscribe: (options?: { readonly signal?: AbortSignal }) => stream.stream(options?.signal),
    },
  }

  return { ctx, commands, calls, state }
}

function createPlan(directory: string, name: string, body: string): string {
  const plansDir = join(directory, ".omo", "plans")
  mkdirSync(plansDir, { recursive: true })
  const planPath = join(plansDir, `${name}.md`)
  writeFileSync(planPath, body, "utf-8")
  return planPath
}

const COMPLETE_PLAN = [
  "## Todos",
  "",
  "- [x] 1. First task",
  "- [x] 2. Second task",
  "",
  "## Final Verification Wave",
  "",
  "- [x] F1. Final audit",
  "",
].join("\n")

const OPEN_PLAN = [
  "## Todos",
  "",
  "- [x] 1. First task",
  "- [ ] 2. Second task",
  "",
  "## Final Verification Wave",
  "",
  "- [x] F1. Final audit",
  "",
].join("\n")

const tempDirs: string[] = []

function makeTempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "omo-commands-"))
  tempDirs.push(directory)
  return directory
}

async function waitFor(check: () => boolean, label: string): Promise<void> {
  const startedAt = Date.now()
  while (!check()) {
    if (Date.now() - startedAt > 2000) {
      throw new Error(`timed out waiting for ${label}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

afterEach(() => {
  for (const directory of tempDirs.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe("registerCommands", () => {
  test("#given a plugin context #when commands register #then start-work, ulw-execute and stop-continuation exist", async () => {
    // given
    const directory = makeTempDirectory()
    const stream = createEventStream()
    const { ctx, commands } = makeContext(directory, stream)

    // when
    const cleanup = await registerCommands(ctx as never)

    // then
    expect([...commands.keys()].sort()).toEqual(["start-work", "stop-continuation", "ulw-execute"])
    await cleanup()
  })
})

describe("start-work", () => {
  test("#given a named plan #when start-work runs #then goal is set, atlas is selected, boulder is active and the session prompts once", async () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, "plan", COMPLETE_PLAN)
    const stream = createEventStream()
    const { ctx, commands, calls } = makeContext(directory, stream)
    const cleanup = await registerCommands(ctx as never)

    // when
    await commands.get("start-work")?.execute({
      sessionID: "ses_start",
      prompt: { text: "plan" },
      delivery: "queue",
    })

    // then
    expect(calls.command).toHaveLength(1)
    expect(calls.command[0]?.name).toBe("goal")
    const objective = calls.command[0]?.text ?? ""
    expect(objective).toContain(planPath)
    expect(objective.toLowerCase()).toContain("one top-level checkbox is one unit of work")
    expect(objective).toContain("do not mark done until every top-level checkbox is [x]")

    expect(calls.switchAgent).toEqual([{ sessionID: "ses_start", agent: "atlas" }])
    expect(calls.prompt).toHaveLength(1)
    expect(calls.prompt[0]?.text).toContain(planPath)
    expect(calls.prompt[0]?.delivery).toBe("queue")

    const state = readBoulderState(directory)
    expect(state?.active_plan).toBe(planPath)
    expect(state?.session_ids).toContain(normalizeSessionId("ses_start"))
    const activeWorkId = state?.active_work_id ?? ""
    expect(state?.works?.[activeWorkId]?.status).toBe("active")

    await cleanup()
  })

  test("#given --make-pr #when start-work runs #then the objective and template carry the delivery mode", async () => {
    // given
    const directory = makeTempDirectory()
    createPlan(directory, "delivery-plan", COMPLETE_PLAN)
    const stream = createEventStream()
    const { ctx, commands, calls } = makeContext(directory, stream)
    const cleanup = await registerCommands(ctx as never)

    // when
    await commands.get("ulw-execute")?.execute({
      sessionID: "ses_delivery",
      prompt: { text: "delivery-plan --make-pr" },
      delivery: "steer",
    })

    // then
    expect(calls.command[0]?.text).toContain("--make-pr")
    expect(calls.prompt[0]?.text).toContain("make-pr")

    await cleanup()
  })
})

describe("stop-continuation", () => {
  test("#given an active start-work #when stop-continuation runs #then the goal clears, the session interrupts and the work pauses without a prompt", async () => {
    // given
    const directory = makeTempDirectory()
    createPlan(directory, "plan", COMPLETE_PLAN)
    const stream = createEventStream()
    const { ctx, commands, calls } = makeContext(directory, stream)
    const cleanup = await registerCommands(ctx as never)
    await commands.get("start-work")?.execute({
      sessionID: "ses_stop",
      prompt: { text: "plan" },
      delivery: "queue",
    })
    const promptsBeforeStop = calls.prompt.length

    // when
    await commands.get("stop-continuation")?.execute({
      sessionID: "ses_stop",
      prompt: { text: "" },
      delivery: "queue",
    })

    // then
    const clearCalls = calls.command.filter((call) => call.text === "clear")
    expect(clearCalls).toHaveLength(1)
    expect(clearCalls[0]?.name).toBe("goal")
    expect(calls.interrupt).toEqual([{ sessionID: "ses_stop", resume: false }])
    expect(calls.prompt).toHaveLength(promptsBeforeStop)

    const state = readBoulderState(directory)
    const activeWorkId = state?.active_work_id ?? ""
    expect(state?.works?.[activeWorkId]?.status).toBe("paused")
    expect(state?.status).toBe("paused")

    await cleanup()
  })
})

describe("completion transition", () => {
  test("#given the native goal is complete and every checkbox is [x] #when an execution succeeds #then the boulder completes and the goal clears", async () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, "plan", COMPLETE_PLAN)
    const stream = createEventStream()
    const { ctx, commands, calls, state } = makeContext(directory, stream)
    const cleanup = await registerCommands(ctx as never)
    await commands.get("start-work")?.execute({
      sessionID: "ses_idle",
      prompt: { text: "plan" },
      delivery: "queue",
    })
    state.goalPayload = { status: "complete" }

    // when
    stream.push({ type: "session.execution.succeeded", data: { sessionID: "ses_idle" } })

    // then
    await waitFor(() => calls.command.some((call) => call.text === "clear"), "goal clear")
    const boulder = readBoulderState(directory)
    const work = Object.values(boulder?.works ?? {}).find((candidate) => candidate.active_plan === planPath)
    expect(work?.status).toBe("completed")
    expect(calls.goalGet).toContainEqual({ sessionID: "ses_idle" })

    await cleanup()
  })

  test("#given one checkbox is still open #when an execution succeeds with a complete goal #then nothing completes or clears", async () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, "plan", OPEN_PLAN)
    const stream = createEventStream()
    const { ctx, commands, calls, state } = makeContext(directory, stream)
    const cleanup = await registerCommands(ctx as never)
    await commands.get("start-work")?.execute({
      sessionID: "ses_open",
      prompt: { text: "plan" },
      delivery: "queue",
    })
    state.goalPayload = { status: "complete" }

    // when
    stream.push({ type: "session.execution.succeeded", data: { sessionID: "ses_open" } })

    // then
    await waitFor(() => calls.goalGet.length > 0, "goal read")
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(calls.command.some((call) => call.text === "clear")).toBe(false)
    const boulder = readBoulderState(directory)
    const work = Object.values(boulder?.works ?? {}).find((candidate) => candidate.active_plan === planPath)
    expect(work?.status).toBe("active")

    await cleanup()
  })

  test("#given a host that still emits session.idle #when the session goes idle with a complete goal #then the boulder still completes", async () => {
    // given
    const directory = makeTempDirectory()
    const planPath = createPlan(directory, "plan", COMPLETE_PLAN)
    const stream = createEventStream()
    const { ctx, commands, calls, state } = makeContext(directory, stream)
    const cleanup = await registerCommands(ctx as never)
    await commands.get("start-work")?.execute({
      sessionID: "ses_legacy_idle",
      prompt: { text: "plan" },
      delivery: "queue",
    })
    state.goalPayload = { status: "complete" }

    // when
    stream.push({ type: "session.idle", data: { sessionID: "ses_legacy_idle" } })

    // then
    await waitFor(() => calls.command.some((call) => call.text === "clear"), "goal clear")
    const boulder = readBoulderState(directory)
    const work = Object.values(boulder?.works ?? {}).find((candidate) => candidate.active_plan === planPath)
    expect(work?.status).toBe("completed")

    await cleanup()
  })

  test("#given an unrelated session event #when it arrives with a complete goal #then the bridge stays a no-op", async () => {
    // given
    const directory = makeTempDirectory()
    createPlan(directory, "plan", COMPLETE_PLAN)
    const stream = createEventStream()
    const { ctx, commands, calls, state } = makeContext(directory, stream)
    const cleanup = await registerCommands(ctx as never)
    await commands.get("start-work")?.execute({
      sessionID: "ses_started",
      prompt: { text: "plan" },
      delivery: "queue",
    })
    state.goalPayload = { status: "complete" }

    // when
    stream.push({ type: "session.execution.started", data: { sessionID: "ses_started" } })

    // then
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(calls.goalGet).toHaveLength(0)
    expect(calls.command.some((call) => call.text === "clear")).toBe(false)

    await cleanup()
  })
})

describe("failure paths", () => {
  test("#given the native goal command rejects #when start-work runs #then it throws the manual /goal line, does not prompt and leaves boulder inactive", async () => {
    // given
    const directory = makeTempDirectory()
    createPlan(directory, "plan", COMPLETE_PLAN)
    const stream = createEventStream()
    const { ctx, commands, calls, state } = makeContext(directory, stream)
    state.rejectCommandWith = new Error("goal command unavailable")
    const cleanup = await registerCommands(ctx as never)

    // when
    const execution = commands.get("start-work")?.execute({
      sessionID: "ses_fail",
      prompt: { text: "plan" },
      delivery: "queue",
    })

    // then
    await expect(execution).rejects.toThrow(
      "Run /goal <objective> manually: goal command unavailable",
    )
    expect(calls.prompt).toHaveLength(0)
    expect(readBoulderState(directory)).toBeNull()

    await cleanup()
  })

  test("#given no plan exists #when start-work runs #then it throws a clear error and never prompts", async () => {
    // given
    const directory = makeTempDirectory()
    const stream = createEventStream()
    const { ctx, commands, calls } = makeContext(directory, stream)
    const cleanup = await registerCommands(ctx as never)

    // when
    const execution = commands.get("start-work")?.execute({
      sessionID: "ses_none",
      prompt: { text: "missing-plan" },
      delivery: "queue",
    })

    // then
    await expect(execution).rejects.toThrow(/No plan selected/)
    expect(calls.prompt).toHaveLength(0)
    expect(existsSync(join(directory, ".omo", "boulder.json"))).toBe(false)

    await cleanup()
  })
})
