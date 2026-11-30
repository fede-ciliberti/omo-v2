import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { registerCommands } from "./commands"

type PluginContext = Parameters<typeof registerCommands>[0]
type BridgeEvent = { readonly type: string; readonly data?: unknown }

function createFakeContext(directory: string, registered: string[]): PluginContext {
  const ctx = {
    location: { directory },
    command: {
      transform: async (callback: (editor: { add: (definition: { name: string }) => void }) => void) => {
        callback({ add: (definition) => registered.push(definition.name) })
        return { dispose: async () => {} }
      },
    },
    rpc: () => ({ get: async () => undefined }),
    session: {
      switchAgent: async () => {},
      command: async () => {},
      prompt: async () => {},
      interrupt: async () => {},
    },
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

  return ctx as unknown as PluginContext
}

const tempDirs: string[] = []

function makeTempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "omo-goal-command-"))
  tempDirs.push(directory)
  return directory
}

afterEach(() => {
  for (const directory of tempDirs.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe("command bridge vs native /goal", () => {
  test("#given the plugin command register #when it runs #then it adds only start-work, ulw-execute and stop-continuation", async () => {
    // given
    const directory = makeTempDirectory()
    const registered: string[] = []
    const ctx = createFakeContext(directory, registered)

    // when
    const cleanup = await registerCommands(ctx)

    // then
    expect(registered.sort()).toEqual(["start-work", "stop-continuation", "ulw-execute"])
    await cleanup()
  })

  test("#given the plugin command register #when it runs #then it does not shadow the native goal command", async () => {
    // given
    const directory = makeTempDirectory()
    const registered: string[] = []
    const ctx = createFakeContext(directory, registered)

    // when
    const cleanup = await registerCommands(ctx)

    // then
    expect(registered).not.toContain("goal")
    await cleanup()
  })
})
