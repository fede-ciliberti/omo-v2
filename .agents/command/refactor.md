---
description: "(builtin) Intelligent refactoring command with LSP, AST-grep, architecture analysis, codemap, and TDD verification."
---

<command-instruction>
# Intelligent Refactor Command

## Native Primitive Surface

This command runs on the native tool set. Every example below uses only:

- `subagent({ agent, description, prompt })` for delegation. `agent` is one of `explore`, `librarian`, `oracle`, `metis`, `momus`, `multimodal-looker`, `sisyphus-junior`. The returned child session id (`ses_...`) resumes that child when passed back as `sessionID`.
- `todowrite` for the task list.
- `shell`, `read`, `write`, `edit`, `grep`, `glob`, `skill`, `question` for direct work.
- `lsp.*` tools only when the `lsp` MCP is connected.

A skill the child must use is named inside its brief — there is no separate skills argument.

## Usage
```
/refactor <refactoring-target> [--scope=<file|module|project>] [--strategy=<safe|aggressive>]

Arguments:
  refactoring-target: What to refactor. Can be:
    - File path: src/auth/handler.ts
    - Symbol name: "AuthService class"
    - Pattern: "all functions using deprecated API"
    - Description: "extract validation logic into separate module"

Options:
  --scope: Refactoring scope (default: module)
    - file: Single file only
    - module: Module/directory scope
    - project: Entire codebase

  --strategy: Risk tolerance (default: safe)
    - safe: Conservative, maximum test coverage required
    - aggressive: Allow broader changes with adequate coverage
```

## What This Command Does

Performs intelligent, deterministic refactoring with full codebase awareness. Unlike blind search-and-replace, this command:

1. **Understands your intent** - Analyzes what you actually want to achieve
2. **Maps the codebase** - Builds a definitive codemap before touching anything
3. **Assesses risk** - Evaluates test coverage and determines verification strategy
4. **Plans meticulously** - Produces a detailed plan with a planning child
5. **Executes precisely** - Step-by-step refactoring with LSP and AST-grep
6. **Verifies constantly** - Runs tests after each change to ensure zero regression

---

# PHASE 0: INTENT GATE (MANDATORY FIRST STEP)

**BEFORE ANY ACTION, classify and validate the request.**

## Step 0.1: Parse Request Type

| Signal | Classification | Action |
|--------|----------------|--------|
| Specific file/symbol | Explicit | Proceed to codebase analysis |
| "Refactor X to Y" | Clear transformation | Proceed to codebase analysis |
| "Improve", "Clean up" | Open-ended | **MUST ask**: "What specific improvement?" |
| Ambiguous scope | Uncertain | **MUST ask**: "Which modules/files?" |
| Missing context | Incomplete | **MUST ask**: "What's the desired outcome?" |

## Step 0.2: Validate Understanding

Before proceeding, confirm:
- [ ] Target is clearly identified
- [ ] Desired outcome is understood
- [ ] Scope is defined (file/module/project)
- [ ] Success criteria can be articulated

**If ANY of above is unclear, ASK CLARIFYING QUESTION:**

```
I want to make sure I understand the refactoring goal correctly.

**What I understood**: [interpretation]
**What I'm unsure about**: [specific ambiguity]

Options I see:
1. [Option A] - [implications]
2. [Option B] - [implications]

**My recommendation**: [suggestion with reasoning]

Should I proceed with [recommendation], or would you prefer differently?
```

## Step 0.3: Create Initial Todos

**IMMEDIATELY after understanding the request, create todos:**

```
todowrite([
  {"id": "phase-1", "content": "PHASE 1: Codebase analysis - launch parallel explore children", "status": "pending", "priority": "high"},
  {"id": "phase-2", "content": "PHASE 2: Build codemap - map dependencies and impact zones", "status": "pending", "priority": "high"},
  {"id": "phase-3", "content": "PHASE 3: Test assessment - analyze test coverage and verification strategy", "status": "pending", "priority": "high"},
  {"id": "phase-4", "content": "PHASE 4: Plan generation - dispatch the planning child", "status": "pending", "priority": "high"},
  {"id": "phase-5", "content": "PHASE 5: Execute refactoring - step-by-step with continuous verification", "status": "pending", "priority": "high"},
  {"id": "phase-6", "content": "PHASE 6: Final verification - full test suite and regression check", "status": "pending", "priority": "high"}
])
```

---

# PHASE 1: CODEBASE ANALYSIS (PARALLEL EXPLORATION)

**Mark phase-1 as in_progress.**

## 1.1: Launch Parallel Explore Children (ONE block)

Fire ALL five `subagent` calls in ONE assistant block, then end the turn and collect on the idle notification:

```
// Child 1: Find the refactoring target
subagent({
  agent: "explore",
  description: "Locate the refactoring target",
  prompt: "Find all occurrences and definitions of [TARGET].
  Report: file paths, line numbers, usage patterns."
})

// Child 2: Find related code
subagent({
  agent: "explore",
  description: "Map dependents of the target",
  prompt: "Find all code that imports, uses, or depends on [TARGET].
  Report: dependency chains, import graphs."
})

// Child 3: Find similar patterns
subagent({
  agent: "explore",
  description: "Find analogous patterns",
  prompt: "Find similar code patterns to [TARGET] in the codebase.
  Report: analogous implementations, established conventions."
})

// Child 4: Find tests
subagent({
  agent: "explore",
  description: "Find tests covering the target",
  prompt: "Find all test files related to [TARGET].
  Report: test file paths, test case names, coverage indicators."
})

// Child 5: Architecture context
subagent({
  agent: "explore",
  description: "Map architectural context",
  prompt: "Find architectural patterns and module organization around [TARGET].
  Report: module boundaries, layer structure, design patterns in use."
})
```

Do not poll and do not re-run any of these searches yourself. Each child returns a `sessionID`; keep all five — a follow-up goes back to the same child with `sessionID`, never to a new one.

## 1.2: Direct Tool Exploration (non-overlapping work only)

While the five children run, use direct tools on work that does not overlap what you just delegated:

### LSP Tools for Precise Analysis:

```typescript
// Find definition(s)
LspGotoDefinition(filePath, line, character)  // Where is it defined?

// Find ALL usages across workspace
LspFindReferences(filePath, line, character, includeDeclaration=true)

// Get file structure
LspDocumentSymbols(filePath)  // Hierarchical outline
LspWorkspaceSymbols(filePath, query="[target_symbol]")  // Search by name

// Get current diagnostics
lsp_diagnostics(filePath)  // Errors, warnings before we start
```

### AST-Grep Skill for Pattern Analysis:

```bash
// Find structural patterns
python3 scripts/ast_grep_helper.py search 'function $NAME($$$) { $$$ }' --lang ts src/

# Preview refactoring first
sg --pattern '[old_pattern]' --rewrite '[new_pattern]' --lang ts src/
```

### Grep for Text Patterns:

```
grep(pattern="[search_term]", path="src/", include="*.ts")
```

## 1.3: Collect Child Results

```
// Each result arrives attached to its child session id
[child_1_sessionID] → occurrences report
[child_2_sessionID] → dependency report
[child_3_sessionID] → pattern report
[child_4_sessionID] → test report
[child_5_sessionID] → architecture report
```

A child that has not reported yet means the turn ends and the idle notification resumes you. Never substitute your own search for a result you already delegated.

**Mark phase-1 as completed after all results collected.**

---

# PHASE 2: BUILD CODEMAP (DEPENDENCY MAPPING)

**Mark phase-2 as in_progress.**

## 2.1: Construct Definitive Codemap

Based on Phase 1 results, build:

```
## CODEMAP: [TARGET]

### Core Files (Direct Impact)
- `path/to/file.ts:L10-L50` - Primary definition
- `path/to/file2.ts:L25` - Key usage

### Dependency Graph
```
[TARGET] 
├── imports from: 
│   ├── module-a (types)
│   └── module-b (utils)
├── imported by:
│   ├── consumer-1.ts
│   ├── consumer-2.ts
│   └── consumer-3.ts
└── used by:
    ├── handler.ts (direct call)
    └── service.ts (dependency injection)
```

### Impact Zones
| Zone | Risk Level | Files Affected | Test Coverage |
|------|------------|----------------|---------------|
| Core | HIGH | 3 files | 85% covered |
| Consumers | MEDIUM | 8 files | 70% covered |
| Edge | LOW | 2 files | 50% covered |

### Established Patterns
- Pattern A: [description] - used in N places
- Pattern B: [description] - established convention
```

## 2.2: Identify Refactoring Constraints

Based on codemap:
- **MUST follow**: [existing patterns identified]
- **MUST NOT break**: [critical dependencies]
- **Safe to change**: [isolated code zones]
- **Requires migration**: [breaking changes impact]

**Mark phase-2 as completed.**

---

# PHASE 3: TEST ASSESSMENT (VERIFICATION STRATEGY)

**Mark phase-3 as in_progress.**

## 3.1: Detect Test Infrastructure

```bash
# Check for test commands
cat package.json | jq '.scripts | keys[] | select(test("test"))'

# Or for Python
ls -la pytest.ini pyproject.toml setup.cfg

# Or for Go
ls -la *_test.go
```

## 3.2: Analyze Test Coverage

```
// Find all tests related to target
subagent({
  agent: "explore",
  description: "Analyze test coverage for the target",
  prompt: "Analyze test coverage for [TARGET]:
  1. Which test files cover this code?
  2. What test cases exist?
  3. Are there integration tests?
  4. What edge cases are tested?
  5. Estimated coverage percentage?"
})
```

## 3.3: Determine Verification Strategy

Based on test analysis:

| Coverage Level | Strategy |
|----------------|----------|
| HIGH (>80%) | Run existing tests after each step |
| MEDIUM (50-80%) | Run tests + add safety assertions |
| LOW (<50%) | **PAUSE**: Propose adding tests first |
| NONE | **BLOCK**: Refuse aggressive refactoring |

**If coverage is LOW or NONE, ask user:**

```
Test coverage for [TARGET] is [LEVEL].

**Risk Assessment**: Refactoring without adequate tests is dangerous.

Options:
1. Add tests first, then refactor (RECOMMENDED)
2. Proceed with extra caution, manual verification required
3. Abort refactoring

Which approach do you prefer?
```

## 3.4: Document Verification Plan

```
## VERIFICATION PLAN

### Test Commands
- Unit: `bun test` / `npm test` / `pytest` / etc.
- Integration: [command if exists]
- Type check: `tsc --noEmit` / `pyright` / etc.

### Verification Checkpoints
After each refactoring step:
1. lsp_diagnostics → zero new errors
2. Run test command → all pass
3. Type check → clean

### Regression Indicators
- [Specific test that must pass]
- [Behavior that must be preserved]
- [API contract that must not change]
```

**Mark phase-3 as completed.**

---

# PHASE 4: PLAN GENERATION (PLANNING CHILD)

**Mark phase-4 as in_progress.**

## 4.1: Dispatch the Planning Child

```
subagent({
  agent: "sisyphus-junior",
  description: "Create a detailed refactoring plan",
  prompt: `## 1. TASK
Produce a detailed, atomic refactoring plan for the goal below.

## 2. EXPECTED OUTCOME
A numbered plan whose every step names exact files, line ranges, a rollback strategy and a verification command.

## 3. REQUIRED TOOLS
Load the \`ulw-plan\` skill with the \`skill\` tool before planning. Use \`read\`/\`grep\`/\`glob\` for context. Do NOT edit any file.

## 4. MUST DO
  ## Refactoring Goal
  [User's original request]

  ## Codemap (from Phase 2)
  [Insert codemap here]

  ## Test Coverage (from Phase 3)
  [Insert verification plan here]

  ## Constraints
  - MUST follow existing patterns: [list]
  - MUST NOT break: [critical paths]
  - MUST run tests after each step

  ## Requirements
  1. Break down into atomic refactoring steps
  2. Each step must be independently verifiable
  3. Order steps by dependency (what must happen first)
  4. Specify exact files and line ranges for each step
  5. Include rollback strategy for each step
  6. Define commit checkpoints

## 5. MUST NOT DO
Do not write code, do not edit files, do not run the refactor.

## 6. CONTEXT
[Paths, the established patterns, and every constraint found in Phases 1-3.]`
})
```

## 4.2: Review and Validate Plan

After receiving the plan:

1. **Verify completeness**: All identified files addressed?
2. **Verify safety**: Each step reversible?
3. **Verify order**: Dependencies respected?
4. **Verify verification**: Test commands specified?

## 4.3: Register Detailed Todos

Convert the plan output into granular todos:

```
todowrite([
  // Each step from the plan becomes a todo
  {"id": "refactor-1", "content": "Step 1: [description]", "status": "pending", "priority": "high"},
  {"id": "verify-1", "content": "Verify Step 1: run tests", "status": "pending", "priority": "high"},
  {"id": "refactor-2", "content": "Step 2: [description]", "status": "pending", "priority": "medium"},
  {"id": "verify-2", "content": "Verify Step 2: run tests", "status": "pending", "priority": "medium"},
  // ... continue for all steps
])
```

**Mark phase-4 as completed.**

---

# PHASE 5: EXECUTE REFACTORING (DETERMINISTIC EXECUTION)

**Mark phase-5 as in_progress.**

## 5.1: Execution Protocol

For EACH refactoring step:

### Pre-Step
1. Mark step todo as `in_progress`
2. Read current file state
3. Verify lsp_diagnostics is baseline

### Execute Step
Use appropriate tool:

**For Symbol Renames:**
```typescript
lsp_prepare_rename(filePath, line, character)  // Validate rename is possible
lsp_rename(filePath, line, character, newName)  // Execute rename
```

**For Pattern Transformations:**
```bash
// Preview first
sg --pattern '[pattern]' --rewrite '[rewrite]' --lang ts path/to/file.ts

// If preview looks good, execute
python3 scripts/ast_grep_helper.py replace '[pattern]' '[rewrite]' --lang ts path/to/file.ts --apply
```

**For Structural Changes:**
```typescript
// Use Edit tool for precise changes
edit(filePath, oldString, newString)
```

### Post-Step Verification (MANDATORY)

```typescript
// 1. Check diagnostics
lsp_diagnostics(filePath)  // Must be clean or same as baseline

// 2. Run tests
shell("bun test")  // Or appropriate test command

// 3. Type check
shell("tsc --noEmit")  // Or appropriate type check
```

### Step Completion
1. If verification passes → Mark step todo as `completed`
2. If verification fails → **STOP AND FIX**

## 5.2: Failure Recovery Protocol

If ANY verification fails:

1. **STOP** immediately
2. **REVERT** the failed change
3. **DIAGNOSE** what went wrong
4. **OPTIONS**:
   - Fix the issue and retry
   - Skip this step (if optional)
   - Consult oracle agent for help
   - Ask user for guidance

**NEVER proceed to next step with broken tests.**

## 5.3: Commit Checkpoints

After each logical group of changes:

```bash
git add [changed-files]
git commit -m "refactor(scope): description

[details of what was changed and why]"
```

**Mark phase-5 as completed when all refactoring steps done.**

---

# PHASE 6: FINAL VERIFICATION (REGRESSION CHECK)

**Mark phase-6 as in_progress.**

## 6.1: Full Test Suite

```bash
# Run complete test suite
bun test  # or npm test, pytest, go test, etc.
```

## 6.2: Type Check

```bash
# Full type check
tsc --noEmit  # or equivalent
```

## 6.3: Lint Check

```bash
# Run linter
eslint .  # or equivalent
```

## 6.4: Build Verification (if applicable)

```bash
# Ensure build still works
bun run build  # or npm run build, etc.
```

## 6.5: Final Diagnostics

```typescript
// Check all changed files
for (file of changedFiles) {
  lsp_diagnostics(file)  // Must all be clean
}
```

## 6.6: Generate Summary

```markdown
## Refactoring Complete

### What Changed
- [List of changes made]

### Files Modified
- `path/to/file.ts` - [what changed]
- `path/to/file2.ts` - [what changed]

### Verification Results
- Tests: PASSED (X/Y passing)
- Type Check: CLEAN
- Lint: CLEAN
- Build: SUCCESS

### No Regressions Detected
All existing tests pass. No new errors introduced.
```

**Mark phase-6 as completed.**

---

# CRITICAL RULES

## NEVER DO
- Skip lsp_diagnostics check after changes
- Proceed with failing tests
- Make changes without understanding impact
- Use `as any`, `@ts-ignore`, `@ts-expect-error`
- Delete tests to make them pass
- Commit broken code
- Refactor without understanding existing patterns

## ALWAYS DO
- Understand before changing
- Preview structural rewrites before applying them
- Verify after every change
- Follow existing codebase patterns
- Keep todos updated in real-time
- Commit at logical checkpoints
- Report issues immediately

## ABORT CONDITIONS
If any of these occur, **STOP and consult user**:
- Test coverage is zero for target code
- Changes would break public API
- Refactoring scope is unclear
- 3 consecutive verification failures
- User-defined constraints violated

---

# Tool Usage Philosophy

You already know these tools. Use them intelligently:

## LSP Tools
Leverage LSP tools for precision analysis. Key patterns:
- **Understand before changing**: `LspGotoDefinition` to grasp context
- **Impact analysis**: `LspFindReferences` to map all usages before modification
- **Safe refactoring**: `lsp_prepare_rename` → `lsp_rename` for symbol renames
- **Continuous verification**: `lsp_diagnostics` after every change

## AST-Grep
Use the `ast-grep` skill helper or `sg` CLI for structural transformations.
**Critical**: Always preview first, review, then execute.

## Agents
Delegation is `subagent({ agent, description, prompt })`; the six-section brief is described in Phase 5-P.
- `explore`: Parallel codebase pattern discovery
- `sisyphus-junior`: Plan formalization and one specified implementation unit per child
- `oracle`: Read-only consultation for complex architectural decisions and debugging
- `librarian`: **Use proactively** when encountering deprecated methods or library migration tasks. Query official docs and OSS examples for modern replacements.

## Deprecated Code & Library Migration
When you encounter deprecated methods/APIs during refactoring:
1. Fire `librarian` to find the recommended modern alternative
2. **DO NOT auto-upgrade to latest version** unless user explicitly requests migration
3. If user requests library migration, use `librarian` to fetch latest API docs before making changes

---

**Remember: Refactoring without tests is reckless. Refactoring without understanding is destructive. This command ensures you do neither.**

<user-request>
$ARGUMENTS
</user-request>


---

# Parallel Execution Protocol (native `subagent` fan-out)

The phases above describe one step at a time. When the plan yields three or more file-independent steps, run them as one fan-out instead of a sequential loop. Everything below **overrides Phase 4.1 and Phase 5**; Phase 6 stays as written.

## Phase 4 override: the plan must carry a staffing block

When you dispatch the planning child in Phase 4.1, append this requirement to its brief:

```
7. (REQUIRED) Output a Parallelism Staffing section with these fields — a missing field fails Phase 5.0:
   - total_atomic_steps: integer
   - file_independent_steps: integer (no cross-file blocker)
   - cross_file_dependent_steps: integer (has blockers)
   - per_step_assignment: [{step_id, executor: 'mechanical' | 'reasoning', blockedBy: [step_ids], rationale}]
   - dispatch_path_recommendation: 'parallel' | 'sequential' with reason
```

Classification rules the planning child must apply to each step:

- `mechanical`: LSP rename, extract variable, inline, simple move, signature change with no call-site logic.
- `reasoning`: extract function, restructure a conditional, pattern transformation, cross-file API change.

Recommend `parallel` when `file_independent_steps >= 3`; recommend `sequential` otherwise.

## Phase 5 override: pick the dispatch path

Read the staffing block. If a required field is missing, fail here and resume the planning child with `sessionID`, naming the exact missing fields. Do not proceed on a partial plan.

- **Parallel path (5-P)**: the plan recommends `parallel` AND `file_independent_steps >= 3`.
- **Sequential path (5-S)**: otherwise — keep the 5.1 / 5.2 / 5.3 loop above.

Record the chosen path as a `todowrite` item.

## Phase 5-P: one `subagent` per batch, in one block

### Batching

Group the steps so no two children touch the same file. A step that blocks another goes into a later wave, not the same block. Target 3-6 batches; fewer than three independent steps is not a fan-out and belongs on the sequential path.

### Dispatch

Fire one `subagent` call per batch, all in ONE assistant block:

```
subagent({
  agent: "sisyphus-junior",
  description: "Refactor batch <N>: <short description>",
  prompt: `## 1. TASK
Execute exactly these plan steps: <step ids>.

## 2. EXPECTED OUTCOME
<the exact edits, and the command that proves them>

## 3. REQUIRED TOOLS
`read`, `edit`, and `lsp.*` when the lsp MCP is connected; the `ast-grep` skill (`sg`) for structural rewrites, preview before applying. Load the skills named here: <skills>.

## 4. MUST DO
Apply the per-step instructions verbatim: target files, line ranges, rollback strategy. Then run <per-step verification command>.

## 5. MUST NOT DO
No scope expansion. Do not run the full suite — the Lead owns the gate. Do not `git add`, do not commit, do not touch a file outside your batch.

## 6. CONTEXT
<codemap fragment + constraints + established patterns + the intent card: what must not change>`
})
```

Rationale for this shape:

- **No verifier child.** Verification is the Lead's job on the real tree with `shell`, because a delegated verdict is a claim, not evidence.
- **Mechanical and reasoning steps split only when they touch disjoint files.** A batch that mixes both is fine; the executor classification exists to size the brief, not to gate the split.
- **Every returned `sessionID` is kept.** A failed step resumes THAT child with the failing output, never a fresh one.

### Verification loop

- On a child result: read the diff yourself, then run the gate with `shell` (`bun run typecheck`, the targeted test, the build). Exit 0 plus the expected artifact is the pass condition.
- Pass: write the commit checkpoint for that batch (original 5.3), tick that batch's todos, dispatch the next wave.
- Fail: resume the same child with `sessionID`, quoting the failing command and its output. After two rounds of the same failure, or for any decision whose cost of being wrong is high, consult `oracle` once with the failing evidence and the attempted fixes, then act on its answer.
- `lsp.diagnostics` on the touched files is a fast early signal only, and only when the `lsp` MCP is connected. It does not apply the project's compiler options.

Proceed to Phase 6 when every batch is committed and its todos read `completed`.

## MUST NOT (parallel path)

- The Lead never performs the product edits itself — it dispatches and verifies.
- Never put two deliverables in one child: a brief that needs "and" is two children.
- Never accept a child's report in place of the gate you run.
- Never dispatch `oracle` or `librarian` to edit: both are read-only.
- Never reopen finished work with a new child while the previous one is still resumable.

</command-instruction>
