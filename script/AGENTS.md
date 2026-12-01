# script/ -- Build/Publish Automation

## OVERVIEW

Build, publish, QA, changelog, and repo-invariant automation. Run via `bun run <script>` from root package.json. Singular directory name (not `scripts/`, which holds the repo-root dev gates).

## SCRIPTS (top-level)

| File | Purpose |
|------|---------|
| `build.ts` | Main build entry (`bun run build`); runs the node graph in `build-nodes.ts` |
| `build-nodes.ts` | Declares the build node graph and profiles; inspectable without running a build |
| `build-content.ts` | Stage `.agents` project content into `dist/content` |
| `patch-node-require-shim.ts` | Patch `dist/index.js` for Node/Electron require compatibility |
| `publish.ts` | Local multi-package publish alternative (platform packages + npm) |
| `preflight-trust.mjs` | Verify OIDC workspace packages before publishing |
| `release-version.mjs` / `release-latest-flag.ts` | Release version resolution and the GitHub **Latest** badge rule |
| `release-workflow-test-steps.ts` | Canonical release-workflow test step list |
| `print-release-notes.ts` / `generate-changelog.ts` | Release notes from git log, bot-commit filtering |
| `stamp-release-changelog.ts` / `backfill-changelog.ts` | Stamp and backfill changelog sections |
| `changelog-*.ts` | Changelog parse/normalize/section/transform/validate/audit helpers plus live backfill verifiers |
| `stats.ts` | npm + GitHub-release download counts (weekly `stats.yml`) |
| `ci-fast-path.mjs` | CI skip classifier (`classifyCiMode`): platform-sensitive paths and the `ci:full-matrix` label force the full OS matrix |
| `remove-stale-self-package-tests.ts` | Prune self-package tests that reference deleted sources |
| `root-test-serial-quarantine.ts` | Single source of truth for test files every parallel CI leg runs serially first |
| `agent-command-string-scan.ts` | Scan tracked sources for unsafe agent command strings; allowlisted exceptions live in `agent-command-string-audit.allowlist.json` |
| `telemetry-schema-block.mjs` | Generate the telemetry schema doc block (`generateTelemetrySchemaBlock`) |
| `update-frontend-upstreams.mjs` | Bump shared-skills submodules + rewrite ATTRIBUTION pins (`--check` verifies) |
| `npm-invocation.mjs` / `npm-pack-paths.mjs` | Normalize npm invocation and `npm pack` output paths across npm versions |

## SUBDIRS

- `qa/` -- QA drivers: `web-terminal-visual-qa.mjs` (renders TUI evidence through real xterm.js + node-pty in a browser, true color; NEVER tmux capture-pane) with `xterm-live-terminal.mjs` (live capture core), `strip-ansi.mjs`, `web-terminal-redaction.mjs`, and `types/`.
- `fixtures/` -- shared script test fixtures (vendored LSP build owner).
- `installer/` -- installer mirror-plan and install helpers.
- `agent/` -- dev-env contract: `setup.sh`, `cleanup.sh`, `cleanup-hook.sh`, `docker-dev.sh`, `qa-sandbox.sh`, `qa-docker.sh` (see root AGENTS.md DEVELOPMENT ENVIRONMENT).

## TESTS

Co-located per script. Repo-wide meta-audits also live here and run in root `bun test`:

| File | Invariant |
|------|-----------|
| `package-registration-audit.test.ts` | Workspaces registered, devDeps aligned, ROADMAP reverse-dependency edges stay zero, shim inventory complete |
| `shared-core-extraction-guard.test.ts` | `packages/*-core` stay harness-neutral (no harness-adapter imports/deps) |
| `agent-env.test.ts` / `agent-harness-wiring.test.ts` / `agents-md-dev-env.test.ts` | Dev-env scripts, harness wiring files, and the root AGENTS.md DEVELOPMENT ENVIRONMENT section stay in sync |
| `agent-command-string-audit.test.ts` (+ `agent-command-string-scan.test.ts`) | Bare/unsafe agent command strings in tracked sources must be allowlisted (`agent-command-string-audit.allowlist.json`, categorized) |
| `ci-root-test-partition.test.ts` / `root-test-config.test.ts` | `ci.yml` root test job and the `bunfig.*.toml` partition stay in sync |
| `ci-job-summary-workflow.test.ts` | Every step-based workflow job writes a concise Markdown summary |
| `test-environment-isolation.test.ts` | The test preload strips `OPENCODE_SERVER_PASSWORD` so credentials never reach tests |
| `docs-paths-exist.test.mjs` | Backticked repo paths cited in `docs/` resolve |

## TSCONFIG

`tsconfig.json` is script-specific (separate from package `src/`). It includes all top-level `script/*.ts` files plus `installer/**` and `qa/**` (excluding `qa/fixtures/**`), so build and release automation stay in the Bun-typed TypeScript project. Typechecked via `bun run typecheck:script`.

## NOTE

CI uses plain `bun test`; there is no sharding or split isolation runner.
