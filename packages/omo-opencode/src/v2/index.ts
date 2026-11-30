import { Plugin } from "@opencode/plugin"
import { registerAgents } from "./agents"
import { registerCommands } from "./commands"
import { registerMcp } from "./mcp"
import { registerSkills } from "./skills"

/**
 * [OMC] v2 entry point — native-first registration.
 *
 * The plugin composes exactly three registers over the native OpenCode v2
 * extension points: agents (`agent.transform`), skills (`skill` catalog) and
 * MCP servers. Everything else — TUI, tools, orchestration, continuation —
 * belongs to the native harness, so no additional wiring is composed here.
 *
 * Each register is isolated: one failing to register must not take down the
 * rest of the plugin. Cleanup functions are composed and invoked in reverse
 * registration order.
 */
export const omoV2Plugin = Plugin.define({
  id: "oh-my-openagent",
  async setup(ctx) {
    const cleanups: Array<() => Promise<void>> = []

    try {
      cleanups.push(await registerAgents(ctx))
    } catch (error) {
      console.error("[OMC] v2 registerAgents failed:", error)
    }

    try {
      cleanups.push(await registerMcp(ctx))
    } catch (error) {
      console.error("[OMC] v2 registerMcp failed:", error)
    }

    try {
      cleanups.push(await registerSkills(ctx))
    } catch (error) {
      console.error("[OMC] v2 registerSkills failed:", error)
    }

    try {
      cleanups.push(await registerCommands(ctx))
    } catch (error) {
      console.error("[OMC] v2 registerCommands failed:", error)
    }

    return async () => {
      for (const dispose of cleanups.reverse()) {
        try {
          await dispose()
        } catch (error) {
          console.error("[OMC] v2 dispose step failed:", error)
        }
      }
    }
  },
})

export default omoV2Plugin
