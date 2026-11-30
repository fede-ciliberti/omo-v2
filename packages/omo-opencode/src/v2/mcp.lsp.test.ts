import { describe, expect, it } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createLspServerConfig } from "./mcp"

const REPO_ROOT = resolve(import.meta.dir, "..", "..", "..", "..")
const LSP_CLI_RELATIVE = join("dist", "cli.js")
const LSP_PACKAGE_NAME = "@code-yeongyu/lsp-tools-mcp"

describe("createLspServerConfig", () => {
  it("spawns the workspace lsp-tools-mcp stdio entry directly, with no extra argument", () => {
    // given
    const env = {}

    // when
    const config = createLspServerConfig(env, REPO_ROOT)

    // then
    expect(config.enabled).toBe(true)
    expect(config.command).toEqual([join(REPO_ROOT, "packages", "lsp-tools-mcp", LSP_CLI_RELATIVE)])
    expect(config.environment).toBeUndefined()
  })

  it("resolves the published node_modules layout when no workspace package is present", () => {
    // given
    const root = mkdtempSync(join(tmpdir(), "omo-lsp-published-"))
    const publishedCli = join(root, "node_modules", LSP_PACKAGE_NAME, LSP_CLI_RELATIVE)
    mkdirSync(join(root, "node_modules", LSP_PACKAGE_NAME, "dist"), { recursive: true })
    writeFileSync(publishedCli, "process.exit(0)\n")

    try {
      // when
      const config = createLspServerConfig({}, root)

      // then
      expect(config.enabled).toBe(true)
      expect(config.command).toEqual([publishedCli])
      expect(config.environment).toBeUndefined()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it("stays disabled with an inert command when nothing resolves", () => {
    // given
    const emptyDir = mkdtempSync(join(tmpdir(), "omo-lsp-no-repo-"))

    try {
      // when
      const config = createLspServerConfig({}, emptyDir)

      // then
      expect(config.enabled).toBe(false)
      expect(config.command).toEqual(["node", "-e", "process.exit(1)"])
      expect(config.environment).toBeUndefined()
    } finally {
      rmSync(emptyDir, { recursive: true, force: true })
    }
  })
})
