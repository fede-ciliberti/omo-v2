# docs/ — User-Facing Documentation

## OVERVIEW

Documentation for the OpenCode v2 native-first plugin: how to install it, what it registers,
how the goal/plan/boulder loop works, and the reference for the surfaces it adds.

The web site at [packages/web/](../packages/web) consumes some of these files through its own
copy step; keep the paths stable when you can.

## WHERE TO LOOK

| Audience / Task | Location |
| --- | --- |
| What the plugin is, in one page | [docs/guide/overview.md](guide/overview.md) |
| Installing and loading the plugin | [docs/guide/installation.md](guide/installation.md) |
| Install page the marketing site renders (`plugins` array + tab widget) | [docs/guide/install.md](guide/install.md) |
| Goal, plan, todos, and the boulder bridge | [docs/guide/orchestration.md](guide/orchestration.md) |
| Which agent should run on which model | [docs/guide/agent-model-matching.md](guide/agent-model-matching.md) |
| Feature-by-feature reference (agents, permissions, skills, commands, MCP) | [docs/reference/features.md](reference/features.md) |
| Native host configuration (`opencode.json`) | [docs/reference/opencode-config.md](reference/opencode-config.md) |
| Known issues and accepted limitations | [docs/reference/known-issues.md](reference/known-issues.md) |
| Release gates and the publish workflow | [docs/reference/release-process.md](reference/release-process.md) |
| Native primitive vs plugin-unique coverage | [docs/parity-matrix.md](parity-matrix.md) |
| GitHub PR evidence attachments | [docs/reference/github-attachment-upload.md](reference/github-attachment-upload.md) |
| TUI visual evidence helper | [docs/reference/web-terminal-visual-qa.md](reference/web-terminal-visual-qa.md) |
| Refreshing the model-capabilities snapshot | [docs/model-capabilities-maintenance.md](model-capabilities-maintenance.md) |
| Provenance and license compliance | [docs/provenance.md](provenance.md) |
| Philosophy | [docs/manifesto.md](manifesto.md) |
| Copyable project rules template | [docs/templates/AGENTS.md.example](templates/AGENTS.md.example) |
| Ollama troubleshooting | [docs/troubleshooting/ollama.md](troubleshooting/ollama.md) |
| Privacy & ToS | [docs/legal/](legal) |

## STRUCTURE

```
docs/
├── AGENTS.md                          # this index
├── manifesto.md                       # the "why"
├── model-capabilities-maintenance.md  # model capability snapshot policy
├── parity-matrix.md                   # native primitive vs plugin-unique coverage
├── provenance.md                      # fork provenance and license compliance
├── guide/                             # tutorial-style guides (4 files)
├── reference/                         # API / config / process reference (6 files)
├── legal/                             # privacy-policy.md + terms-of-service.md
├── templates/
│   └── AGENTS.md.example              # copyable project rules template
└── troubleshooting/
    └── ollama.md
```

## CONVENTIONS

- **Every doc describes current behavior.** If a feature is gone, the page is gone. History
  belongs in the git log, not in a page that claims to document today.
- **No plugin config file is documented, because there is none.** Configuration lives in the
  native host config; see [reference/opencode-config.md](reference/opencode-config.md).
- **No HTML.** Markdown only. No `<details>` / `<summary>` (it renders badly in terminals).
- **Code blocks** use language fences. Use `jsonc` for annotated config snippets.
- **Link by relative path** from the file that contains the link, so the tree stays portable.
- **Visual QA evidence** comes from the real-pty + xterm.js flow
  ([`script/qa/web-terminal-visual-qa.mjs`](../script/qa/web-terminal-visual-qa.mjs)); see
  [reference/web-terminal-visual-qa.md](reference/web-terminal-visual-qa.md). Never use
  `tmux capture-pane` for color, layout or CJK evidence.

## ANTI-PATTERNS

- Never add a doc to `guide/` or `reference/` without a `WHERE TO LOOK` entry above.
- Never paste agent-facing system prompts here. They live in
  [`packages/omo-opencode/src/v2/agents.ts`](../packages/omo-opencode/src/v2/agents.ts) and
  the doctrine modules beside it.
- Never document a feature that the code does not implement. The
  [parity matrix](parity-matrix.md) exists so a doc claim has a code path to point at.
- Never reintroduce a removed surface in prose "for completeness". It is not completeness; it
  is a false claim.
