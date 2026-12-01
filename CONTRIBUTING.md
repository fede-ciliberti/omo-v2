# Contributing to oh-my-opencode

Thanks for taking the time to contribute. This guide covers the toolchain, the repository
layout, the conventions and the gates a change has to pass.

## Table of contents

- [Language](#language)
- [Prerequisites](#prerequisites)
- [Development setup](#development-setup)
- [Loading your build in a host](#loading-your-build-in-a-host)
- [Development environment](#development-environment)
- [Credentials and isolation](#credentials-and-isolation)
- [Project structure](#project-structure)
- [Build commands](#build-commands)
- [Code style](#code-style)
- [Making changes](#making-changes)
- [QA discipline](#qa-discipline)
- [Pull request process](#pull-request-process)
- [Publishing](#publishing)

## Language

English is the primary language for issues, pull requests, reviews, documentation and code
comments.

## Prerequisites

- **Bun** — the workspace package manager and test runner (CI pins 1.4.2).
- **Node 24** — required by the vendored `packages/lsp-tools-mcp` project, which builds with
  npm.
- **git** — version control, plus the frontend provenance submodules.

## Development setup

```bash
git clone --recurse-submodules <this-repository>
cd <repository>

# If you cloned without submodules (non-fatal: an offline checkout still builds)
git submodule update --init --recursive

bun install
bun run build
```

The frontend skill's brand and ui-ux references are third-party content kept only as pinned
submodules under `packages/shared-skills/upstreams/`. The build materializes them into
`packages/shared-skills/skills/frontend/references/`.

## Loading your build in a host

The plugin is loaded through the `plugins` array of an OpenCode v2 config, either by package
name or by an absolute path to this checkout:

```json
{
  "plugins": ["oh-my-opencode"]
}
```

```json
{
  "plugins": ["/absolute/path/to/this/repo"]
}
```

A directory entry resolves through the package `exports` map, so run `bun run build` first.
Restart the host after changing the config, and remove any published copy of the plugin from
the array while testing a local build.

## Development environment

[`script/agent/setup.sh`](script/agent/setup.sh) is the single source of truth: it checks the
toolchain, installs dependencies, initializes the provenance submodules, materializes their
references and builds when `dist/index.js` is missing or `OMO_AGENT_FORCE_BUILD=1`.

[`script/agent/cleanup.sh`](script/agent/cleanup.sh) removes regenerable transients; `--deep`
also drops `dist/` and `node_modules/`. Container wiring lives in [`.devcontainer/`](.devcontainer)
and builds from the same scripts.

Keep the scripts, the container files and the pinned versions in sync in the same change that
touches them.

## Credentials and isolation

[`.env.example`](.env.example) is the committed injection point. Copy it to `.env`
(gitignored) once and fill in your keys. Setup and the QA sandbox auto-source it.

For QA, source the isolated sandbox:

```bash
source script/agent/qa-sandbox.sh
```

It exports its own `XDG_*` directories and disables auto-update and model fetching, so QA never
reads or writes your real host state. Never commit a key and never echo one into a log, a
prompt or an issue.

## Project structure

```
packages/
├── omo-opencode/        # the plugin; src/v2/ is the entire entry surface
├── utils/               # shared helpers
├── model-core/          # model resolution
├── boulder-state/       # .omo/boulder.json state machine
├── lsp-core/            # harness-neutral LSP engine
├── mcp-stdio-core/      # JSON-RPC stdio framing
├── lsp-tools-mcp/       # vendored Node-targeted LSP server
├── shared-skills/       # shared SKILL.md bundle
└── web/                 # marketing site, outside the plugin surface

.agents/skills/          # canonical project skills (packaged at build)
.agents/command/         # canonical project commands (packaged at build)
dist/                    # build output
```

`packages/omo-opencode/src/v2/` contains `index.ts` (the `Plugin.define` entry), `agents.ts`,
`skills.ts`, `mcp.ts`, `commands.ts` and `content-root.ts`. See
[`packages/omo-opencode/src/AGENTS.md`](packages/omo-opencode/src/AGENTS.md).

## Build commands

```bash
bun install
bun run typecheck                  # tsgo: root + script + every workspace package
bun test                           # root Bun test suite
bun run build                      # plugin bundle + content staging + declarations
bun run build:content              # restage .agents → dist/content
bun run build:lsp-tools-mcp        # npm ci + build the vendored LSP server
bun run build:shared-skills-assets # stage the shared bundle into dist/skills
bun run clean                      # rm -rf dist
```

Tests are co-located `*.test.ts` files using `bun:test` in given/when/then style.

## Code style

| Convention | Rule |
| --- | --- |
| Package manager | **Bun only** (`bun run`, `bun build`, `bunx`) — npm only inside `packages/lsp-tools-mcp` |
| Types | `bun-types`, never `@types/node` |
| Naming | kebab-case files and directories; factories named `createXxx` |
| Module shape | `index.ts` barrel + concern-split files; no catch-all modules |
| Exports | Barrel re-exports at module boundaries |
| Imports | Relative inside a module; no `@/` aliases outside `packages/web` |

Do not:

- use npm/yarn for the workspace;
- suppress type errors with `as any`, `@ts-ignore` or `@ts-expect-error`;
- leave an empty `catch` block;
- add AI-generated comment bloat or em dashes;
- modify `package.json` versions locally or run `bun publish` directly.

## Making changes

### Adding an agent

1. Add one `AgentDefinition` to `OMC_AGENTS` in `packages/omo-opencode/src/v2/agents.ts` with
   its real system prompt, `mode` and permission rules.
2. Reuse `BASE_PERMISSIONS` as the prefix; narrow it with explicit deny/ask rules.
3. Extend the matrix in
   `packages/omo-opencode/test/v2-contract/agent-permission-matrix.test.ts` so the resulting
   effect per action is pinned by the real evaluator.
4. Run `bun test` and describe the agent's role in the docs table.

### Adding an MCP server

1. Add a config factory in `packages/omo-opencode/src/v2/mcp.ts`.
2. Register it inside `createBuiltinMcps()`.
3. Add the name to the documented inventory and note any environment variable it reads.
4. Run `bun test`.

### Adding a skill

1. Create `.agents/skills/<name>/SKILL.md` with frontmatter (`name`, `description`, and
   `use_when` when activation needs a condition).
2. Keep it self-contained: the file is the whole capability.
3. Run `bun test`.

### Adding a command

1. Create `.agents/command/<name>.md` with frontmatter (`description`, optional
   `argument-hint`) and a `<command-instruction>` body.
2. The build stages it to `dist/content/commands`; the plugin registers it unless the host or
   the project already provides the name.
3. Run `bun test`.

### Adding or changing a bridge command

The boulder bridge is code, not markdown: edit `packages/omo-opencode/src/v2/commands.ts`.
Anything that writes `.omo/boulder.json` must go through that module — it is the single writer.
Test the start, stop and completion transitions, including the partial-plan case where the
bridge must do nothing.

## QA discipline

A change under `packages/omo-opencode/` changes what a host loads, so it must be driven against
a real host and the observed behavior recorded as evidence under
`.omo/evidence/<YYYYMMDD>-<slug>/` (gitignored). Use the
[`opencode-qa`](.agents/skills/opencode-qa/SKILL.md) skill: it maps the blast radius and ships
the isolated scripts that keep your real host state untouched.

"It typechecks" and "`bun test` is green" are prerequisites, not QA. Summarize the evidence in
the PR body; never commit an evidence file.

## Pull request process

1. Branch from `dev`.
2. Make the change following the conventions above.
3. Verify locally:

   ```bash
   bun run typecheck
   bun test
   bun run build
   ```

4. Load the local build in a host and exercise the surface you touched.
5. Commit with a clear message in the present tense.
6. Open the PR and describe the change, the observed behavior and the QA evidence.
7. Land it with a **merge commit** (`gh pr merge <n> --merge --delete-branch`). This repository
   never squash-merges or rebase-merges, and never bypasses a required check.

### PR checklist

- [ ] Code follows the conventions above
- [ ] `bun run typecheck` passes
- [ ] `bun test` passes
- [ ] `bun run build` succeeds
- [ ] Tested against a real host with the local build
- [ ] QA evidence recorded under `.omo/evidence/` and summarized in the PR body (not committed)
- [ ] Docs updated when behavior or paths changed
- [ ] No version change in `package.json`

## Publishing

Publishing runs only through GitHub Actions (`.github/workflows/publish.yml`, manual dispatch):
it publishes `oh-my-opencode` and `oh-my-openagent` with provenance and cuts the GitHub release.

- Never run `bun publish` locally.
- Never edit a version in `package.json`.
- Retire a bad release with a follow-up release, not by rewriting published history.
