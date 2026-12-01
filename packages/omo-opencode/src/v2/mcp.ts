import { existsSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import type { Plugin } from "@opencode/plugin"

/**
 * [OMC] v2 MCP injection port (task 14a).
 *
 * Registers the builtin MCP set over the V2 plugin contract: a `ServerConfig`
 * map (name → `{type, url|command, enabled, …}`) is applied through
 * `ctx.mcp.transform(editor => editor.set(name, ServerConfig))`.
 *
 * Config-shape migration (V1 → V2, verified against the installed 2.1.3
 * `@opencode/schema` — `dist/mcp.d.ts`):
 *
 *   - `enabled: boolean`  →  `disabled?: boolean` (inverted; absent = enabled)
 *   - remote: `url`, `headers`, `oauth`  →  same (all optional except `url`)
 *   - local:  `command: string[]`, `cwd`, `environment`  →  same
 *
 * The inventory injected here is the *builtin* set: `websearch` (exa /
 * tavily), `context7`, `grep_app`, `lsp`. User-config MCP servers (the 15
 * servers in `opencode.json`, e.g. jina-reader/linkup/you/tinyfish) are NOT
 * re-injected — V2 already auto-normalizes the `mcp` map into `mcp.servers`
 * in-memory, so parity only requires the builtin set to be injected
 * programmatically.
 */

// ---------------------------------------------------------------------------
// Types derived from the V2 plugin Context (no @opencode/schema runtime import)
// ---------------------------------------------------------------------------

type PluginContext = Parameters<Parameters<typeof Plugin.define>[0]["setup"]>[0]
type MCPEditor = Parameters<Parameters<PluginContext["mcp"]["transform"]>[0]>[0]
/** The `ctx.mcp.transform` handle; its `dispose()` unregisters the transform. */
type McpRegistration = Awaited<ReturnType<PluginContext["mcp"]["transform"]>>

/** V2 `Mcp.ServerConfig` — the accepted shape of `editor.set(name, config)`. */
export type V2ServerConfig = Parameters<MCPEditor["set"]>[1]

// ---------------------------------------------------------------------------
// Config shapes (V1-style `enabled` flag, converted on the way out)
// ---------------------------------------------------------------------------

export type V1RemoteMcpConfig = {
  readonly type: "remote"
  readonly url: string
  readonly enabled: boolean
  readonly headers?: Record<string, string>
  readonly oauth?: false
}

export type V1LocalMcpConfig = {
  readonly type: "local"
  readonly command: string[]
  readonly enabled: boolean
  readonly cwd?: string
  readonly environment?: Record<string, string>
}

export type V1McpConfig = V1RemoteMcpConfig | V1LocalMcpConfig

// ---------------------------------------------------------------------------
// Shape migration (V1 `enabled` → V2 `disabled`)
// ---------------------------------------------------------------------------

/**
 * Convert a V1 MCP config to the V2 `Mcp.ServerConfig` shape. The V1
 * `enabled: boolean` flag is inverted into the V2 optional `disabled` flag
 * (V2 omits `disabled` for an enabled server).
 */
export function toV2ServerConfig(v1: V1McpConfig): V2ServerConfig {
  if (v1.type === "local") {
    return {
      type: "local",
      command: [...v1.command],
      ...(v1.cwd !== undefined ? { cwd: v1.cwd } : {}),
      ...(v1.environment !== undefined ? { environment: { ...v1.environment } } : {}),
      ...(v1.enabled === false ? { disabled: true } : {}),
    }
  }

  return {
    type: "remote",
    url: v1.url,
    ...(v1.headers !== undefined ? { headers: { ...v1.headers } } : {}),
    ...(v1.oauth !== undefined ? { oauth: v1.oauth } : {}),
    ...(v1.enabled === false ? { disabled: true } : {}),
  }
}

// ---------------------------------------------------------------------------
// Builtin factories (context7, websearch, grep_app)
// ---------------------------------------------------------------------------

const CONTEXT7_URL = "https://mcp.context7.com/mcp"
const GREP_APP_URL = "https://mcp.grep.app"
const EXA_URL = "https://mcp.exa.ai/mcp?tools=web_search_exa"
const TAVILY_URL = "https://mcp.tavily.com/mcp/"

function normalizeContext7ApiKey(value: string | undefined): string | null {
  if (value === undefined || isPlaceholderContext7ApiKey(value)) return null
  return value.trim()
}

function isPlaceholderContext7ApiKey(value: string): boolean {
  const normalized = value.trim().toLowerCase().replace(/[<>"'`]/g, "").replace(/[\s_-]+/g, " ")
  return normalized.length === 0 || normalized === "your api key"
}

export function createContext7Config(
  env: Record<string, string | undefined> = process.env,
): V1RemoteMcpConfig {
  const apiKey = normalizeContext7ApiKey(env.CONTEXT7_API_KEY)
  return {
    type: "remote",
    url: CONTEXT7_URL,
    enabled: true,
    ...(apiKey !== null ? { headers: { Authorization: `Bearer ${apiKey}` } } : {}),
    oauth: false,
  }
}

export function createGrepAppConfig(): V1RemoteMcpConfig {
  return { type: "remote", url: GREP_APP_URL, enabled: true, oauth: false }
}

export function createWebsearchConfig(
  env: Record<string, string | undefined> = process.env,
  provider: "exa" | "tavily" = "exa",
): V1RemoteMcpConfig | undefined {
  if (provider === "tavily") {
    const tavilyKey = env.TAVILY_API_KEY
    if (!tavilyKey) return undefined
    return {
      type: "remote",
      url: TAVILY_URL,
      enabled: true,
      headers: { Authorization: `Bearer ${tavilyKey}` },
      oauth: false,
    }
  }

  return {
    type: "remote",
    url: EXA_URL,
    enabled: true,
    ...(env.EXA_API_KEY ? { headers: { Authorization: `Bearer ${env.EXA_API_KEY}` } } : {}),
    oauth: false,
  }
}

// ---------------------------------------------------------------------------
// LSP stdio entry resolution
// ---------------------------------------------------------------------------

const LSP_PACKAGE_NAME = "@code-yeongyu/lsp-tools-mcp"
const LSP_CLI_RELATIVE = join("dist", "cli.js")
const LSP_WORKSPACE_DIR = join("packages", "lsp-tools-mcp")

function* ancestorDirs(startDir: string): Generator<string> {
  let current = resolve(startDir)
  for (;;) {
    yield current
    const parent = dirname(current)
    if (parent === current) return
    current = parent
  }
}

/**
 * Walk up from the plugin's own directory looking for the vendored
 * `lsp-tools-mcp` stdio entry. Two layouts are checked per ancestor: the
 * workspace layout shipped in this repository
 * (`<ancestor>/packages/lsp-tools-mcp/dist/cli.js`) and the published layout
 * (`<ancestor>/node_modules/@code-yeongyu/lsp-tools-mcp/dist/cli.js`). Nothing
 * here reads a home-directory literal; every candidate is derived from the
 * starting directory at runtime.
 */
function resolveLspCliFromDisk(startDir: string): string | null {
  for (const ancestor of ancestorDirs(startDir)) {
    const workspace = join(ancestor, LSP_WORKSPACE_DIR, LSP_CLI_RELATIVE)
    if (existsSync(workspace)) return workspace
    const installed = join(ancestor, "node_modules", LSP_PACKAGE_NAME, LSP_CLI_RELATIVE)
    if (existsSync(installed)) return installed
  }
  return null
}

/**
 * LSP builtin. The server is the vendored `lsp-tools-mcp` stdio entry spawned
 * DIRECTLY (no daemon indirection, no extra argument). Resolution is disk-only:
 * the workspace or published layout under some ancestor of `startDir`. When the
 * entry does not resolve, the server stays disabled with an inert
 * `node -e process.exit(1)` command so the host never spawns a broken server.
 */
export function createLspServerConfig(
  env: Record<string, string | undefined> = process.env,
  startDir: string = import.meta.dir,
): V1LocalMcpConfig {
  const cli = resolveLspCliFromDisk(startDir)
  return {
    type: "local",
    command: cli !== null ? [cli] : ["node", "-e", "process.exit(1)"],
    enabled: cli !== null,
    ...(env.LSP_TOOLS_MCP_CWD !== undefined ? { cwd: env.LSP_TOOLS_MCP_CWD } : {}),
  }
}

// ---------------------------------------------------------------------------
// Builtin factory
// ---------------------------------------------------------------------------

export type BuiltinMcpOptions = {
  readonly disabledMcps?: readonly string[]
  readonly env?: Record<string, string | undefined>
  readonly websearchProvider?: "exa" | "tavily"
}

export function createBuiltinMcps(options: BuiltinMcpOptions = {}): Record<string, V1McpConfig> {
  const disabled = new Set(options.disabledMcps ?? [])
  const env = options.env ?? process.env
  const mcps: Record<string, V1McpConfig> = {}

  if (!disabled.has("websearch")) {
    const websearch = createWebsearchConfig(env, options.websearchProvider ?? "exa")
    if (websearch) mcps.websearch = websearch
  }
  if (!disabled.has("context7")) {
    mcps.context7 = createContext7Config(env)
  }
  if (!disabled.has("grep_app")) {
    mcps.grep_app = createGrepAppConfig()
  }
  if (!disabled.has("lsp")) {
    mcps.lsp = createLspServerConfig(env)
  }

  return mcps
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export type RegisterMcpOptions = BuiltinMcpOptions & {
  /**
   * Additional servers merged after the builtin set.
   */
  readonly extraServers?: Readonly<Record<string, V1McpConfig>>
}

export async function registerMcp(
  ctx: PluginContext,
  options: RegisterMcpOptions = {},
): Promise<() => Promise<void>> {
  const builtins = createBuiltinMcps(options)
  const servers: Record<string, V1McpConfig> = { ...builtins, ...(options.extraServers ?? {}) }

  // One transform per server; every handle is kept so the cleanup unregisters
  // all of them instead of dropping the registrations.
  const registrations: McpRegistration[] = []
  for (const [name, v1] of Object.entries(servers)) {
    const v2 = toV2ServerConfig(v1)
    registrations.push(await ctx.mcp.transform((editor) => editor.set(name, v2)))
  }

  return async () => {
    for (const registration of registrations) {
      await registration.dispose()
    }
  }
}
