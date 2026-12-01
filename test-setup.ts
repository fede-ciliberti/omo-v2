/// <reference types="bun-types" />
import { afterEach, beforeEach, mock, setDefaultTimeout } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
// Task 20 (V2-only fork): the V1-line omo-opencode tree is gone, so the resets it backed
// are either inlined here or dropped. Everything else (vendored lsp-daemon, senpi lazy
// barrels, hermetic HOME, env/cwd/global snapshots, mock hygiene) stays because the
// remaining packages' tests rely on this preload.
import { installModuleMockLifecycle } from "./test-support/module-mock-lifecycle"
import { ensureVendoredLspDaemonBuilt } from "./script/ensure-vendored-lsp-daemon"

// Mirrors the removed V1 `data-path` helper: the per-test cache reset only needs the
// directory, not the writability fallback (rmSync is force-mode anyway).
const OMO_CACHE_DIR_NAME = "oh-my-opencode"

function getOmoOpenCodeCacheDir(): string {
  const cacheRoot = process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache")
  return join(cacheRoot, OMO_CACHE_DIR_NAME)
}

// Installer/doctor integration tests need the vendored lsp-daemon dist that CI builds
// out-of-band before `bun test`; mirror that here so fresh clones/worktrees pass too.
await ensureVendoredLspDaemonBuilt({
  packageDir: join(import.meta.dir, "packages", "lsp-daemon"),
})

// senpi-task reads the @earendil-works/pi-tui and @code-yeongyu/senpi namespaces lazily
// (render helpers and child-session values) so the built task/member blobs do not statically bind
// those barrels; tests call those helpers synchronously, so warm both boundaries once per test
// process here. Production warms them at the explicit async entry points (task component
// registration, runner start/resume, tool execute).
const { loadPiTui } = await import("./packages/senpi-task/src/lazy/pi-tui")
const { loadSenpiBarrel } = await import("./packages/senpi-task/src/lazy/senpi-barrel")
await Promise.all([loadPiTui(), loadSenpiBarrel()])

// This raises the floor for the FIRST test file of a sequential run only: Bun (1.4.0/1.4.1) resets
// the default to its built-in 5000ms for every later file, and only the CLI flag reaches all of them
// (bunfig [test] timeout and a beforeEach re-assert were both measured not to). CI therefore passes
// --timeout explicitly: the Windows wrapper injects 30000 for every job it launches, and the POSIX
// multi-file invocations in ci.yml carry 20000. Keep those three numbers in step. Local single-file
// runs get this value; a file that needs more still sets its own budget.
setDefaultTimeout(process.platform === "win32" ? 30_000 : 20_000)

// Skill/agent/command discovery reads the developer's real HOME (~/.agents/skills,
// ~/.claude, ~/.config/opencode). A machine with real user skills installed then makes
// discovery tests pass or fail depending on whose laptop runs them. Point HOME (and
// USERPROFILE, which os.homedir() reads on Windows) at one empty per-process temp dir so
// discovery always falls back to the builtins the tests assert on. The discovery code
// resolves home through getHomeDirectory() (process.env.HOME || USERPROFILE || homedir()),
// so setting these env vars is sufficient — os.homedir() itself caches the OS home at
// process start and ignores this mutation. Deliberately NOT setting XDG_* or CLAUDE/OPENCODE
// config dirs: config-dir tests control those themselves.
//
// Applied ONCE at module load, not per-test: the beforeEach env snapshot below captures
// this hermetic HOME for tests that don't touch it, and the afterEach restore keeps it.
// A per-test re-application would clobber HOME for suites that set their own HOME in a
// beforeAll (e.g. openclaw reply-listener daemon tests) and only reset state — not HOME —
// in their beforeEach, so it must NOT run every test.
const HERMETIC_HOME = mkdtempSync(join(tmpdir(), "omo-test-home-"))
process.env.HOME = HERMETIC_HOME
process.env.USERPROFILE = HERMETIC_HOME
// A run started inside a live omo session inherits its agent dir; drop it so agent-dir state
// (task stores, sessions) resolves under the hermetic HOME exactly as it does in CI.
for (const name of ["OMO_CODING_AGENT_DIR", "SENPI_CODING_AGENT_DIR", "PI_CODING_AGENT_DIR"]) delete process.env[name]
delete process.env.OPENCODE_SERVER_PASSWORD

let isGlobalMockCleanup = false
const { restoreModuleMocks } = installModuleMockLifecycle(mock, {
  shouldPreserveActiveMocksOnRestore: () => isGlobalMockCleanup,
  registerGlobalRestore: true,
})
let environmentSnapshot: NodeJS.ProcessEnv = { ...process.env }
let workingDirectorySnapshot = process.cwd()
const fetchSnapshot = globalThis.fetch
const dateNowSnapshot = Date.now
const setTimeoutSnapshot = globalThis.setTimeout
const clearTimeoutSnapshot = globalThis.clearTimeout
const setIntervalSnapshot = globalThis.setInterval
const clearIntervalSnapshot = globalThis.clearInterval

function cleanupOmoCacheDir(cacheDir: string): void {
  rmSync(cacheDir, { recursive: true, force: true })
}

beforeEach(() => {
  environmentSnapshot = { ...process.env }
  workingDirectorySnapshot = process.cwd()
  process.env.OMO_DISABLE_POSTHOG = "true"
  cleanupOmoCacheDir(getOmoOpenCodeCacheDir())
})

afterEach(() => {
  const currentCacheDir = getOmoOpenCodeCacheDir()

  for (const key of Object.keys(process.env)) {
    if (!(key in environmentSnapshot)) {
      delete process.env[key]
    }
  }

  for (const [key, value] of Object.entries(environmentSnapshot)) {
    if (value === undefined) {
      delete process.env[key]
      continue
    }

    process.env[key] = value
  }

  if (process.cwd() !== workingDirectorySnapshot) {
    process.chdir(workingDirectorySnapshot)
  }
  globalThis.fetch = fetchSnapshot
  Date.now = dateNowSnapshot
  globalThis.setTimeout = setTimeoutSnapshot
  globalThis.clearTimeout = clearTimeoutSnapshot
  globalThis.setInterval = setIntervalSnapshot
  globalThis.clearInterval = clearIntervalSnapshot

  cleanupOmoCacheDir(currentCacheDir)
  cleanupOmoCacheDir(getOmoOpenCodeCacheDir())
  isGlobalMockCleanup = true
  try {
    mock.restore()
    restoreModuleMocks()
  } finally {
    isGlobalMockCleanup = false
  }
})
