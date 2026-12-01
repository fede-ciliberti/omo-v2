# packages/ — monorepo packages

One OpenCode v2 plugin plus the packages it actually consumes. Nothing here targets a second
harness.

## Overview

`omo-opencode` is the adapter and the build entry: `packages/omo-opencode/src/v2/index.ts` is
bundled to the root `dist/`. The root `package.json` `files` array ships `dist/`,
`.agents/skills`, `.agents/command`, the vendored LSP server and the shared skills bundle.
Every other package is a workspace dependency with its own boundary; check the package before
assuming a publication or install surface.

## Role map

| Role | Packages |
| --- | --- |
| **Adapter** | [`omo-opencode`](omo-opencode/src/AGENTS.md) — the whole plugin surface, `src/v2/` |
| **Core** | [`utils`](utils/AGENTS.md), [`model-core`](model-core/AGENTS.md), [`boulder-state`](boulder-state/AGENTS.md), [`lsp-core`](lsp-core/AGENTS.md), [`mcp-stdio-core`](mcp-stdio-core/AGENTS.md) |
| **Skills** | [`shared-skills`](shared-skills/AGENTS.md) — the shared `SKILL.md` bundle |
| **MCP (vendored)** | `lsp-tools-mcp` — Node-targeted LSP server, built with npm + vitest |
| **Web** | `web` — marketing site, own lockfile and own CI |

Workspaces are declared in the root `package.json`: `utils`, `model-core`, `boulder-state`,
`shared-skills`, `lsp-core`, `mcp-stdio-core`, `omo-opencode`. `lsp-tools-mcp` is vendored and
deliberately outside the workspace set: it is installed and built with `npm` so its Node target
and its `dist/` stay independent of the Bun workspace.

## Adapter

`omo-opencode` holds the entire plugin: `src/v2/` with `index.ts` (the `Plugin.define` entry),
`agents.ts` + `agents/`, `skills.ts`, `mcp.ts`, `commands.ts` + `commands/` and
`content-root.ts`. It imports `@opencode/plugin`; no other package may. Details:
[`packages/omo-opencode/src/AGENTS.md`](omo-opencode/src/AGENTS.md).

## Core packages

| Package | Purpose |
| --- | --- |
| `utils` | Shared helpers: deep-merge, snake-case, frontmatter, file utils |
| `model-core` | Model resolution pipeline with an injected `ProviderCache`; per-agent and per-category model requirements |
| `boulder-state` | `.omo/boulder.json` state machine, split storage, plan checklist parsing, stale-work reconciliation |
| `lsp-core` | Harness-neutral LSP engine, request context, tool definitions, MCP entry helpers |
| `mcp-stdio-core` | JSON-RPC stdio framing and dispatch primitives shared by the MCP servers |

Core packages stay harness-neutral: they must not import `@opencode/plugin` or any adapter.
`script/shared-core-extraction-guard.test.ts` enforces it.

## MCP package

`lsp-tools-mcp/` is a vendored standalone project (`.github/`, `CHANGELOG.md`, `LICENSE`,
`src/`, `test/`, `biome.json`, `vitest.config.ts`). It serves the LSP tools — status,
diagnostics, definition, references, symbols, rename, install decision — over stdio and
consumes `lsp-core` + `mcp-stdio-core`. Build it with `bun run build:lsp-tools-mcp`
(`npm ci` + `npm run build`); the plugin resolves its `dist/cli.js` at runtime.

## Skills package

`shared-skills/` ships the shared `SKILL.md` bundle (`skills/` in dev, `dist/skills` once
packaged) and exposes `sharedSkillsRootPath()`. The plugin registers it after the native
catalog and the project tree, so a project skill of the same id wins.

## Conventions

- **No new package without explicit need.** Every sibling complicates publish and CI; justify
  the boundary first.
- **`lsp-tools-mcp` is vendored.** Never convert it to a workspace package and never
  hand-edit its `dist/`; rebuild it with `bun run build:lsp-tools-mcp`.
- **`packages/web/` is excluded from root `bun test`** and runs its own workflows.
- **Core stays neutral.** A host import in a core package is a bug, not a shortcut.

## Anti-patterns

- Never publish a sibling package manually; use the GitHub Actions workflows.
- Never copy code between packages by hand — share through a core package or document the
  duplication.
- Never add a catch-all module (`utils.ts`, `helpers.ts`, `service.ts`) inside a package.
