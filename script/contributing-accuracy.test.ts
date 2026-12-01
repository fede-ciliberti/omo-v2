import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const CONTRIBUTING_PATH = join(import.meta.dir, "..", "CONTRIBUTING.md")

function readContributing(): string {
  return readFileSync(CONTRIBUTING_PATH, "utf8")
}

describe("CONTRIBUTING.md accuracy", () => {
  test("#given the contributor guide #when scanned for known-wrong tokens #then no stale defect survives", () => {
    // given
    const content = readContributing()

    // when
    // static scan of the rendered guide

    // then
    const forbidden: ReadonlyArray<readonly [token: string, defect: string]> = [
      ["oh-my-opencode/dist/index.js", "D1 broken local plugin path (wrong clone dir + wrong relative root)"],
      ["utils.ts", "D8/D13 prescribes a catch-all file the repo explicitly bans"],
      ["builtinTools", "D14 wrong tool registration entrypoint"],
      ["builtinAgents", "D9 wrong agent registration entrypoint"],
      ["onSessionStart", "D11/D12 invented hook handler shape"],
    ]
    for (const [token, defect] of forbidden) {
      expect(content, `must not document ${defect}`).not.toContain(token)
    }
  })

  test("#given the contributor guide #when scanned for the real registration entrypoints #then current symbols are documented", () => {
    // given
    const content = readContributing()

    // then
    const required: ReadonlyArray<readonly [token: string, why: string]> = [
      ["OMC_AGENTS", "D9 real agent registry in src/v2/agents.ts"],
      ["createBuiltinMcps", "D15 real MCP registry function"],
      ["packages/omo-opencode/src/v2/agents.ts", "the real agent registration file"],
      ["packages/omo-opencode/src/v2/mcp.ts", "the real MCP registration file"],
      [".agents/skills", "the canonical project skill tree"],
      [".agents/command", "the canonical project command tree"],
      ["boulder.json", "the bridge state file that has a single writer"],
    ]
    for (const [token, why] of required) {
      expect(content, `must document ${why}`).toContain(token)
    }
  })

  test("#given the contributor guide #when scanned for testing + QA discipline #then bun test and evidence rules are present", () => {
    // given
    const content = readContributing()

    // then
    expect(content).toContain("bun test")
    expect(content).toContain("bun run typecheck")
    expect(content).toContain(".omo/evidence")
    expect(content).toContain("opencode-qa")
  })

  test("#given the contributor guide #when scanned for the dev-environment sections #then cross-harness setup, credentials, and isolation are documented", () => {
    // given
    const content = readContributing()
    const lower = content.toLowerCase()

    // then
    expect(content).toContain("Development environment")
    expect(content).toContain("script/agent/setup.sh")
    expect(content).toContain("script/agent/cleanup.sh")
    expect(content).toContain(".env.example")
    expect(lower).toContain("credential")
    expect(lower).toContain("isolat")
  })
})
