# scripts/ - Root Dev Gates

## OVERVIEW

Small dev gates that are intentionally separate from the primary Bun/TypeScript automation in singular `script/`. Each gate ships a bash and a PowerShell variant; `gate-fixtures/` holds the clean/dirty sample trees the gates are exercised against.

## WHERE TO LOOK

| File | Purpose |
|------|---------|
| `gate-any.sh` / `gate-any.ps1` | Fail when `: any` type suppressions appear in source under the target directory |
| `gate-deps.sh` / `gate-deps.ps1` | Fail on forbidden `@opencode-ai/*` deps and on `@opencode/*` deps not pinned exactly |
| `gate-v1-imports.sh` / `gate-v1-imports.ps1` | Fail when stale `@opencode-ai/*` imports remain in source |
| `gate-fixtures/` | Clean and dirty sample trees used to exercise the gates |

## COMMANDS

```bash
bash scripts/gate-any.sh
bash scripts/gate-deps.sh
bash scripts/gate-v1-imports.sh
```

Each gate defaults to `packages/` and accepts an optional target directory argument.

## CONVENTIONS

- Keep these files plain shell/PowerShell; they are ad-hoc developer gates, not part of the build pipeline.
- Put build, release, QA, and repository-invariant automation in `script/`, not here.
- Error output names the offending file and rule without exposing credentials or environment dumps.

## ANTI-PATTERNS

- Do not move these helpers into `script/` without updating every caller.
- Do not duplicate gate rules inside tests; exercise the shipped scripts against `gate-fixtures/`.
