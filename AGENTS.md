# oh-my-opencode — native-first OpenCode v2 plugin

This repository is a **single OpenCode v2 plugin**. It registers agents, skills, MCP servers
and commands over the native plugin API and delegates everything else to the host. There is
no CLI, no installer, no downloaded binary, and no second harness.

- Build entry: [`packages/omo-opencode/src/v2/index.ts`](packages/omo-opencode/src/v2/index.ts)
- Package: `oh-my-opencode`, dual-published as `oh-my-openagent`
- Runtime contract: `@opencode/plugin` (pinned in `package.json` devDependencies)
- Loaded through the host's `plugins` array — see [README.md](./README.md)

An earlier multi-harness edition and the V1 architecture were removed; see git history. Do
not document a path or feature that is not in this tree.

## Repository map

```
oh-my-opencode/
├── packages/
│   ├── omo-opencode/          # the plugin adapter; src/v2/ is the whole entry surface
│   ├── utils/                 # shared helpers: deep-merge, frontmatter, file utils
│   ├── model-core/            # model resolution pipeline (ProviderCache injection)
│   ├── boulder-state/         # .omo/boulder.json state machine + plan checklist parsing
│   ├── lsp-core/              # harness-neutral LSP engine, tool defs, MCP entry helpers
│   ├── mcp-stdio-core/        # JSON-RPC stdio framing and dispatch primitives
│   ├── lsp-tools-mcp/         # vendored Node-targeted LSP MCP server (npm + vitest)
│   ├── shared-skills/         # the shared SKILL.md bundle
│   └── web/                   # marketing site (own lockfile, own CI workflow)
├── .agents/                   # canonical project skills + commands (packaged at build)
├── script/                    # Bun/TS build, publish and repo-invariant automation
├── scripts/                   # repo-root Node ESM dev gates
├── docs/                      # user-facing documentation
├── tests/ test-support/       # repo-level integration tests and shared helpers
├── dist/                      # build output (gitignored)
└── .omo/                      # agent workspace: plans, evidence, ulw-execute ledger
```

`packages/web/` has its own `bun.lock` and its own workflows; it is not part of the plugin
publish surface. Full package breakdown: [`packages/AGENTS.md`](packages/AGENTS.md). Plugin
source breakdown: [`packages/omo-opencode/src/AGENTS.md`](packages/omo-opencode/src/AGENTS.md).

## Initialization flow

`Plugin.define({ id: "oh-my-openagent", setup })` composes four registers and nothing else:

```
setup(ctx)
  ├─→ registerAgents(ctx)     # ctx.agent.transform: upsert OMC agents, default = sisyphus
  │                            # + ctx.session.hook("context"): doctrine request shaping
  ├─→ registerMcp(ctx)        # ctx.mcp.transform: websearch, context7, grep_app, lsp
  ├─→ registerSkills(ctx)     # ctx.skill.transform: user tree, project .agents, shared bundle
  └─→ registerCommands(ctx)   # ctx.command.transform: bridge + packaged commands
                              # + ctx.event.subscribe: turn-completion watcher
                              #   (session.execution.succeeded, session.idle fallback)
```

Every register runs inside its own `try/catch`; one failure is logged and the others still
compose. The returned disposer runs the per-register cleanups in reverse registration order.

## Registration modules

| File | Responsibility |
| --- | --- |
| `v2/index.ts` | `Plugin.define` entry, register composition, reverse cleanup |
| `v2/agents.ts` + `v2/agents/` | `OMC_AGENTS` roster, `BASE_PERMISSIONS`, `PROMETHEUS_PERMISSIONS`, canonical `sisyphus`/`atlas` doctrines, per-model-family overlays, doctrine hook |
| `v2/skills.ts` | `SKILL.md` frontmatter parsing and `Skill.Info` registration with native-catalog → user → project → packaged precedence |
| `v2/mcp.ts` | Builtin MCP factories, V1→V2 config shape mapping, LSP stdio entry resolution |
| `v2/commands.ts` + `v2/commands/` | Boulder bridge commands, plan selection, goal objective building, completion transition, packaged command registration |
| `v2/content-root.ts` | Packaged `content/` discovery and `.agents` project precedence |

## Agents and permissions

The OMC roster is registered by upserting each definition into the native agent catalog. The
native `build` and `plan` agents keep their own mode (`primary`), permissions, paths and model:
the plugin only hides them from the agent switcher, and `sisyphus` stays the default agent.

| Agent | Mode | Role |
| --- | --- | --- |
| `sisyphus` | primary | Orchestrator: todo-first planning, search sizing, delegation; set as the default agent |
| `hephaestus` | primary | Autonomous deep worker that explores before acting and finishes end to end |
| `prometheus` | primary | Interview-mode planner; writes `.omo/plans/*.md`, never implements |
| `atlas` | primary | Executes a plan through the native `subagent` primitive until the list is done |
| `oracle` | subagent | Read-only consultant for hard debugging and architecture decisions |
| `librarian` | subagent | External repo, library and documentation research |
| `explore` | subagent | Contextual grep over the local codebase, parallel-friendly |
| `multimodal-looker` | subagent | Interprets PDFs, images and diagrams |
| `metis` | subagent | Pre-planning analysis of ambiguity and failure points |
| `momus` | subagent | Plan reviewer for clarity, verifiability and completeness |
| `sisyphus-junior` | subagent | Focused executor with the same discipline and no delegation |

Permissions are native rules, not a parallel system:

- `BASE_PERMISSIONS` starts with `{ action: "*", resource: "*", effect: "allow" }` so an action
  the definition does not enumerate keeps the native default instead of waiting on an
  unanswered `ask` (a pending prompt in a background session blocks forever).
- `.env`, `.env.*` reads stay `ask`; `.env.example` is explicitly allowed afterwards.
- Rules are last-match-wins, so a definition can narrow or re-assert the base.
- `prometheus` denies `subagent` to everything except the read-only roster (`explore`, `librarian`,
  `metis`, `momus`, `oracle`, `multimodal-looker`) and `edit` outside `.omo/plans/**`.
- `oracle`, `librarian`, `explore`, `metis` and `momus` deny `edit`; `sisyphus-junior` denies
  `subagent`; `multimodal-looker` denies all but `read` (with the secret-read policy restored).

Adding an agent means adding one `AgentDefinition` to `OMC_AGENTS` with its real system prompt
and permission list. The per-agent permission matrix in
`packages/omo-opencode/test/v2-contract/agent-permission-matrix.test.ts` pins the effect each
agent ends up with.

## Goal loop and boulder bridge

The loop is native: `/goal` (set, get, pause, resume, clear), the native `plan` agent, native
`subagent`, native `todowrite` and native permissions. OMC does not ship a competing goal or
continuation engine. `todowrite` is gated off by default on OpenCode v2.4.3: opt in with
`experimental.todo: true` in `opencode.json` or `OPENCODE_FLAGS=todo`.

`v2/commands.ts` is a thin hybrid bridge and the **single writer** of `.omo/boulder.json`:

- `/start-work` / `/ulw-execute` pick a plan (`.omo/plans/*.md`, or the active boulder work),
  record or resume the boulder work, switch the session to `atlas`, set the native goal from
  the plan, then prompt the session once. Arguments: plan name, `--worktree <path>`,
  `--make-pr`, `--ship`.
- `/stop-continuation` clears the native goal, interrupts the session and pauses the work.
- turn completion (`session.execution.succeeded`, or `session.idle` where the host still emits
  it) → completion: only when the goal status is `complete` **and** every top-level
  plan checkbox is `[x]` **and** the final verification wave is approved does the bridge call
  `completeBoulder` and clear the goal. Anything else is a no-op.

Failure ordering matters: if switching to `atlas` or setting the goal fails, the previous
boulder state is restored before the error propagates. The agent edits plans; it never edits
`.omo/boulder.json`.

## Skills and packaged content

`.agents/skills` and `.agents/command` are the canonical project trees. `script/build-content.ts`
copies them to `dist/content/skills` and `dist/content/commands`, so an installed plugin
exposes them without a consumer-side `.agents` tree. In the dev repo there is no built
`content/`, and the project `.agents` tree always wins over the packaged copy.

Registration order decides precedence: native catalog → `~/.config/opencode/skills` (read
only) → project `.agents` → packaged `content/` → shared bundle. Ids are deduped, so a project
or user skill is never clobbered. Commands follow the same rule and never override a name the
host or the project already provides.

`@oh-my-opencode/shared-skills` ships the shared bundle
(`packages/shared-skills/skills` in dev, `dist/skills` once packaged) and exposes
`sharedSkillsRootPath()`.

## MCP servers

| Name | Kind | Notes |
| --- | --- | --- |
| `websearch` | remote | Exa by default, Tavily when a Tavily key is configured |
| `context7` | remote | `CONTEXT7_API_KEY` forwarded when present; placeholder keys ignored |
| `grep_app` | remote | Public code search |
| `lsp` | local stdio | Spawns `packages/lsp-tools-mcp/dist/cli.js` directly (workspace or published layout). Resolution is disk-only; when nothing resolves the server stays disabled with an inert `node -e process.exit(1)` command |

The host already normalizes user-level MCP config, so only this builtin set is injected.

## Conventions

- **Runtime:** Bun. Vendored `packages/lsp-tools-mcp` is the Node-targeted exception (npm +
  vitest, not a workspace member).
- **TypeScript:** strict, ESNext, bundler resolution, `bun-types` (never `@types/node`).
- **Tests:** `bun:test`, co-located `*.test.ts`, given/when/then (`#given`/`#when`/`#then`
  or inline comments). Never Arrange-Act-Assert comments.
- **Module shape:** `index.ts` barrels, no catch-all files (`utils.ts`, `helpers.ts`,
  `service.ts`), 200 LOC soft limit.
- **Imports:** relative inside a module, barrel across modules. No path aliases inside package
  `src/`; `packages/web/` is the only `@/*` zone.
- **Naming:** kebab-case files and directories; factories named `createXxx`.
- **Comments:** no em dashes, no filler adverbs, no restating the code.

## Anti-patterns (blocking)

- Never `as any`, `@ts-ignore`, `@ts-expect-error`, or suppressed lint errors.
- Never empty `catch` blocks.
- Never delete or weaken a failing test to make a gate green; fix the code.
- Never commit unless explicitly asked; never push without explicit authorization.
- Never write to an existing file without reading it first.
- Never run `bun publish` directly and never change `package.json` `version` locally.
- Never hand-edit `dist/`; it is build output.
- Never add a second writer for `.omo/boulder.json`.
- Never assert authored prompt or documentation wording in a test. Test machine-consumed
  fields, byte equality between shipped artifacts, or observable runtime behavior.

## Commands

```bash
bun install                        # workspace dependencies
bun test                           # root Bun test suite
bun run typecheck                  # tsgo: root + script + every workspace package
bun run build                      # plugin bundle, content staging, declarations
bun run build:content              # restage .agents → dist/content
bun run build:lsp-tools-mcp        # npm ci + build the vendored LSP server
bun run build:shared-skills-assets # stage the shared bundle into dist/skills
bun run clean                      # rm -rf dist
```

## Development environment

The single source of truth is [`script/agent/setup.sh`](script/agent/setup.sh): it checks the
toolchain (bun, node, git; warns when tmux is missing), runs `bun install`, initializes the
frontend provenance submodules and materializes their references (both non-fatal offline),
and builds only when `dist/index.js` is missing or `OMO_AGENT_FORCE_BUILD=1`.

[`script/agent/cleanup.sh`](script/agent/cleanup.sh) removes regenerable transients; `--deep`
also drops `dist/` and `node_modules/`. [`script/agent/qa-sandbox.sh`](script/agent/qa-sandbox.sh)
exports an isolated throwaway environment (its own `XDG_*` directories) so QA never touches
the host's real OpenCode state.

[`.env.example`](.env.example) is the committed credential injection point: copy it to `.env`
(gitignored) once. Setup and the QA sandbox auto-source it. Never commit a real key and never
print one.

Container wiring lives in [`.devcontainer/`](.devcontainer) (Node 24 + Bun + tmux, matching
CI). Keep the scripts, the harness wiring files and the pinned versions in sync in the same
change that touches them, and mirror the change in [CONTRIBUTING.md](./CONTRIBUTING.md).

## CI/CD

| Workflow | Purpose |
| --- | --- |
| `ci.yml` | `ci-mode` fast-path classifier, `block-master-pr`, `test`, `typecheck`, `build`, `draft-release` on `dev` |
| `publish.yml` | Manual dispatch: gates, release metadata, `npm publish` of `oh-my-opencode` and `oh-my-openagent`, GitHub release, master mirror |
| `cla.yml` | CLA assistant |
| `lint-workflows.yml` | actionlint over `.github/workflows/**` |
| `review-claims.yml` | Review-claim labels |
| `package-labels.yml` | Package labels on issues and PRs |
| `stats.yml` | Weekly download counts |
| `web-ci.yml` / `web-deploy.yml` | `packages/web` build and Cloudflare deploy |
| `bot-merge.yml` | Bot merge handling |

CI runs `bun test`, `bun run typecheck` and `bun run build`. There is no other gate to keep
green.

## PR merge policy

- PRs into `dev` MUST land with a **merge commit**: `gh pr merge <n> --merge --delete-branch`.
- NEVER squash-merge or rebase-merge, even if a generic skill or branch protection default
  suggests it.
- NEVER use `--admin` or any required-check override. A red required check is a blocker.
- Reducing a failure count is not a green result: never `test.skip`, weaken assertions, add
  retries, or exclude a platform to make a gate disappear.
- A gate that did not return before the merge is never reported as passed.

Review-claim labels (`will-review`, `in-review`, `stale-review`) block merge while applied;
only the claimer's review clears them.

## Versioning and deploy

- Level: `minimal`; trunk `v2`; remote `origin` = the public fork
  (`fede-ciliberti/omo-v2`). The upstream repository is read-only and never receives a push.
- Code changes (source, tests, scripts, workflows, agent rules) → branch + PR with a merge
  commit, only with explicit authorization. Docs with no runtime effect (`*.md`) → direct
  commit to the trunk.
- Validation is syntactic plus the smoke the change needs: `bun run typecheck`, `bun test`,
  `bun run build`.
- Rollback: `git revert` on the trunk.

## Notes

- **Build:** `script/build.ts` runs a small node graph — `lsp-tools-mcp`, `index`, `content`,
  `shared-skills-assets`, `node-require-shim`, `declarations`. The bundle externalizes `zod`,
  `@opencode/plugin`, `@opencode/client`.
- **Package surface:** `main` → `dist/index.js`, `types` → `dist/v2/index.d.ts`, and `files`
  ships `dist/`, `.agents/skills`, `.agents/command`, `lsp-core` sources, the vendored LSP
  server and the shared skills bundle.
- **Logger:** the plugin logs to the console; there is no file logger or rotation to manage.
- **Vendored LSP build:** `packages/lsp-tools-mcp` needs its `dist/` before anything resolves
  the `lsp` server; `bun run build` handles it as a build node.
- **Test meta-audits:** `script/package-registration-audit.test.ts`,
  `script/shared-core-extraction-guard.test.ts`, `script/contributing-accuracy.test.ts` and
  `script/agents-md-dev-env.test.ts` keep the workspace registration, the core-package
  neutrality and these docs aligned with reality. Update them with the doc they guard.
- **Docs:** start at [README.md](./README.md) and [docs/guide/overview.md](./docs/guide/overview.md).

## Code map

| Symbol | Location | Role |
| --- | --- | --- |
| `omoV2Plugin` | `packages/omo-opencode/src/v2/index.ts` | `Plugin.define` entry; composes the four registers |
| `registerAgents` / `OMC_AGENTS` | `packages/omo-opencode/src/v2/agents.ts` | Agent upsert + default agent + doctrine hook |
| `BASE_PERMISSIONS` / `SECRET_READ_PERMISSIONS` | `packages/omo-opencode/src/v2/agents.ts` | Native permission base and secret-read policy |
| `registerSkills` / `parseSkillFrontmatter` | `packages/omo-opencode/src/v2/skills.ts` | Skill discovery, precedence, registration |
| `registerMcp` / `createBuiltinMcps` | `packages/omo-opencode/src/v2/mcp.ts` | Builtin MCP set and config shape mapping |
| `registerCommands` / `isFinalWaveApproved` | `packages/omo-opencode/src/v2/commands.ts` | Boulder bridge and completion transition |
| `resolveContentDirs` | `packages/omo-opencode/src/v2/content-root.ts` | Project `.agents` before packaged `content/` |
| `sharedSkillsRootPath` | `packages/shared-skills/index.mjs` | Resolve the shared skill bundle root |
