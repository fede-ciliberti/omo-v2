import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"

const baseConfigPath = new URL("../bunfig.toml", import.meta.url)
const rootConfigPath = new URL("../bunfig.root.toml", import.meta.url)
const workflowPath = new URL("../.github/workflows/ci.yml", import.meta.url)

function quotedPatterns(config: string): readonly string[] {
  return [...config.matchAll(/"([^"]+\/\*\*)"/g)].map((match) => match[1] ?? "")
}

describe("root test Bun config", () => {
  test("#given package-specific CI jobs #when the root suite config is inspected #then every base ignore remains active", () => {
    expect(existsSync(rootConfigPath)).toBe(true)
    if (!existsSync(rootConfigPath)) return

    const basePatterns = quotedPatterns(readFileSync(baseConfigPath, "utf8"))
    const rootPatterns = quotedPatterns(readFileSync(rootConfigPath, "utf8"))

    for (const pattern of basePatterns) {
      expect(rootPatterns).toContain(pattern)
    }
  })

  test("#given bun 1.3.x test argv #when CI selects the dedicated config #then --config= is passed before test", () => {
    const workflow = readFileSync(workflowPath, "utf8")
    expect(workflow).toContain("bun --config=bunfig.win2.parallel.toml test --timeout 20000\n")
    expect(workflow).not.toContain("bun test -c")
    expect(workflow).not.toContain("format('-c {0}'")
    expect(workflow).not.toContain("--path-ignore-patterns=")
  })

  test("#given bunfig.root.toml #when root tests run #then the vendored LSP package tests stay ignored", () => {
    expect(existsSync(rootConfigPath)).toBe(true)
    if (!existsSync(rootConfigPath)) return

    expect(quotedPatterns(readFileSync(rootConfigPath, "utf8"))).toContain("packages/lsp-tools-mcp/**")
  })
})
