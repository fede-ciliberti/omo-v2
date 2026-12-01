import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { omoV2Plugin } from "./index"

type PluginContext = Parameters<typeof omoV2Plugin.setup>[0]
type BridgeEvent = { readonly type: string; readonly data?: unknown }

type FakeContext = {
  readonly ctx: PluginContext
  readonly addedTools: string[]
  readonly mcpServers: string[]
  readonly commands: string[]
  readonly hits: { agent: number; mcp: number; skill: number; command: number }
}

function createFakeContext(directory: string): FakeContext {
  const addedTools: string[] = []
  const mcpServers: string[] = []
  const commands: string[] = []
  const hits = { agent: 0, mcp: 0, skill: 0, command: 0 }

  const ctx = {
    location: { directory },
    agent: {
      transform: async (
        callback: (editor: {
          update: (id: string, update: (agent: Record<string, unknown>) => void) => void
          default: (id: string) => void
        }) => void,
      ) => {
        hits.agent += 1
        callback({ update: () => {}, default: () => {} })
        return { dispose: async () => {} }
      },
    },
    mcp: {
      transform: async (callback: (editor: { set: (name: string, config: unknown) => void }) => void) => {
        hits.mcp += 1
        callback({ set: (name) => mcpServers.push(name) })
        return { dispose: async () => {} }
      },
    },
    skill: {
      transform: async (
        callback: (editor: { list: () => readonly { id: string }[]; add: (info: unknown) => void }) => void,
      ) => {
        hits.skill += 1
        callback({ list: () => [], add: () => {} })
        return { dispose: async () => {} }
      },
    },
    command: {
      transform: async (
        callback: (editor: { add: (definition: { name: string }) => void }) => void,
      ) => {
        hits.command += 1
        callback({ add: (definition) => commands.push(definition.name) })
        return { dispose: async () => {} }
      },
    },
    tool: {
      transform: async (callback: (editor: { add: (tool: { name: string }) => void }) => void) => {
        callback({ add: (tool) => addedTools.push(tool.name) })
        return { dispose: async () => {} }
      },
    },
    session: {
      hook: async () => ({ dispose: async () => {} }),
      switchAgent: async () => {},
      command: async () => {},
      prompt: async () => {},
      interrupt: async () => {},
    },
    rpc: () => ({ get: async () => undefined }),
    event: {
      subscribe: (options?: { readonly signal?: AbortSignal }) => {
        const signal = options?.signal
        return {
          [Symbol.asyncIterator]() {
            return {
              next(): Promise<IteratorResult<BridgeEvent>> {
                if (signal?.aborted) return Promise.resolve({ done: true, value: undefined })
                return new Promise<IteratorResult<BridgeEvent>>((resolve) => {
                  signal?.addEventListener(
                    "abort",
                    () => resolve({ done: true, value: undefined }),
                    { once: true },
                  )
                })
              },
            }
          },
        }
      },
    },
  }

  return { ctx: ctx as unknown as PluginContext, addedTools, mcpServers, commands, hits }
}

const SHADOW_TOOL_NAMES = [
  "glob",
  "grep",
  "ast_grep_search",
  "background_task",
  "background_output",
  "background_cancel",
]

const tempDirs: string[] = []

function makeTempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "omo-tool-surface-"))
  tempDirs.push(directory)
  return directory
}

afterEach(() => {
  for (const directory of tempDirs.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe("plugin tool surface", () => {
  test("#given the real plugin setup #when it runs against a recording context #then it registers zero plugin tools", async () => {
    // given
    const directory = makeTempDirectory()
    const { ctx, addedTools, hits } = createFakeContext(directory)

    // when
    const cleanup = await omoV2Plugin.setup(ctx)

    // then
    expect(addedTools).toEqual([])
    expect(addedTools.filter((name) => SHADOW_TOOL_NAMES.includes(name))).toEqual([])
    // The setup actually reached the registers, so the empty tool list is not vacuous.
    expect(hits.agent).toBeGreaterThan(0)
    expect(hits.mcp).toBeGreaterThan(0)
    expect(hits.command).toBeGreaterThan(0)
    await cleanup?.()
  })

  test("#given the real plugin setup #when it runs #then it keeps the four builtin MCP servers", async () => {
    // given
    const directory = makeTempDirectory()
    const { ctx, mcpServers } = createFakeContext(directory)

    // when
    const cleanup = await omoV2Plugin.setup(ctx)

    // then
    expect([...new Set(mcpServers)].sort()).toEqual(["context7", "grep_app", "lsp", "websearch"])
    await cleanup?.()
  })
})
