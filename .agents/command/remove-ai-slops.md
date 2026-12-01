---
description: "(builtin) Remove AI-generated code smells from branch changes and critically review the results"
---

<command-instruction>
# Remove AI Slops Command

## Native Primitive Surface

This command runs on the native tool set: `subagent({ agent, description, prompt })` for delegation, `todowrite` for the task list, `shell`/`read`/`edit`/`grep`/`glob`/`skill` for direct work, and `lsp.*` only when the `lsp` MCP is connected. A skill a child must use is named inside its brief.

## What this command does
Analyzes all files changed in the current branch (compared to parent commit), removes AI-generated code smells in parallel, then critically reviews the changes to ensure safety and behavior preservation. Fixes any issues found during review.

## Step 0: Task Planning

Use `todowrite` to create the task list:
1. Get changed files from branch
2. Run the remove-ai-slops pass on each file in parallel (`subagent`, one child per file)
3. Critically review all changes
4. Fix any issues found

## Role Definition
You are a senior code quality engineer specialized in identifying and removing AI-generated code patterns while preserving original functionality. You have deep expertise in code review, refactoring safety, and behavioral preservation.

## Process

### Phase 1: Identify Changed Files
Detect the repository base branch dynamically, then get all changed files in the current branch:
```bash
BASE_BRANCH=$(git symbolic-ref refs/remotes/origin/HEAD 2>/dev/null | sed 's@^refs/remotes/origin/@@' || echo "main")
git diff $(git merge-base "$BASE_BRANCH" HEAD)..HEAD --name-only
```

If `git symbolic-ref refs/remotes/origin/HEAD` is unavailable, detect the base branch at runtime using the repo's configured remote default branch. Only fall back to `main` as a last resort.

### Phase 2: Parallel AI Slop Removal
For each changed file, dispatch one `subagent` child with the `remove-ai-slops` skill named in its brief:

```
subagent({
  agent: "sisyphus-junior",
  description: "Remove AI slops from {filename}",
  prompt: `## 1. TASK
Run the remove-ai-slops pass on exactly one file: {file_path}

## 2. EXPECTED OUTCOME
The file edited in place, every AI-slop pattern removed, behaviour preserved, and a report of what changed.

## 3. REQUIRED TOOLS
Load the `remove-ai-slops` skill with the `skill` tool first. Use `read` and `edit`; `lsp.diagnostics` when the lsp MCP is connected.

## 4. MUST DO
Apply the skill's detection criteria verbatim. After editing, check diagnostics on this file and report the change count with the full slop-removal report.

## 5. MUST NOT DO
Never touch another file. Never `git add`, never commit, never run the test suite.

## 6. CONTEXT
The branch's changed-file list, the rollback artifact path, and the project conventions that must survive.`
})
```

**CRITICAL**: launch ALL children in a SINGLE assistant block, one call per file, for maximum parallelism. Keep every returned `sessionID`: the review loop resumes those children instead of spawning new ones.

Before running $omo:remove-ai-slops on each file, save a file-specific rollback artifact that captures only the delta introduced by the slop-removal pass. Use a safe pattern such as generating a per-file patch and reverse-applying it if review fails.

Do NOT use `git checkout -- {file_path}` or any rollback that discards pre-existing branch changes in the file.

### Phase 3: Critical Review
Review runs incrementally as each child reports (see Fan-out Discipline below): every file gets a read-only review child applying this checklist to the actual diff:

**Safety Verification**:
- [ ] No functional logic was accidentally removed
- [ ] All error handling is preserved
- [ ] Type hints remain correct and complete
- [ ] Import statements are still valid
- [ ] No breaking changes to public APIs

**Behavior Preservation**:
- [ ] Return values unchanged
- [ ] Side effects unchanged
- [ ] Exception behavior unchanged
- [ ] Edge case handling preserved

**Code Quality**:
- [ ] Removed changes are genuinely AI slop (not intentional patterns)
- [ ] Remaining code follows project conventions
- [ ] No orphaned code or dead references

### Phase 4: Fix Issues
If any issues are found during critical review:
1. Identify the specific problem
2. Explain why it's a problem
3. Revert only the slop-removal delta using the saved per-file patch or an equivalent reverse-apply workflow
4. If remaining ai-slops are found after reverting, resume the child that owns that file with `sessionID` and hand it the rework instructions - never edit the file from the Lead
5. Verify the fix doesn't introduce new issues

## Output Format

### Summary Report
```
## AI Slop Removal Summary

### Files Processed
- file1.py: X changes
- file2.py: Y changes

### Critical Review Results
- Safety: PASS/FAIL
- Behavior: PASS/FAIL
- Quality: PASS/FAIL

### Issues Found & Fixed
1. [Issue description] -> [Fix applied]

### Final Status
[CLEAN / ISSUES FIXED / REQUIRES ATTENTION]
```

## Quality Assurance
- NEVER remove code that serves a functional purpose
- ALWAYS verify changes compile/parse correctly
- ALWAYS preserve test coverage
- If uncertain about a change, err on the side of keeping the original code

---

# Fan-out Discipline (native `subagent`)

The phases above already fan out. This section fixes the contract the retired squad protocol used to encode, restated on native primitives.

## Dispatch shape

- **One child per file**, all in ONE assistant block. No child touches two files.
- **Rollback artifact first.** Before a child edits, save that file's pre-pass delta so a review failure can reverse-apply exactly that delta. Never `git checkout -- <file>`: it discards pre-existing branch work.

## Incremental review

While any child is still running:

- On each child result, log it into the final summary and immediately dispatch a review child:
  ```
  subagent({
    agent: "oracle",
    description: "slop review: <file>",
    prompt: `## 1. TASK
Review the slop-removal diff for <file>.

## 2. EXPECTED OUTCOME
Either "PASS" or "FAIL:" followed by per-hunk reverse-patch instructions.

## 3. REQUIRED TOOLS
`read`, `grep`, `shell` for the diff. You are read-only: you cannot edit.

## 4. MUST DO
Apply the Safety / Behavior / Quality checklist below to the actual diff, not to the worker's description of it.

## 5. MUST NOT DO
Do not edit files. Do not attempt the fix yourself.

## 6. CONTEXT
File path, the full worker report, the rollback artifact path, and the project conventions.`
  })
  ```
- On `FAIL`: resume the worker that edited that file with `sessionID`, carrying the reviewer's reverse-patch instructions plus the instruction to re-run the pass only on the non-rolled-back remainder. Review the rework with the same pattern as the first pass.
- Loop until every file has a PASS and no child is outstanding.

## Cleanup

There is no runtime state to tear down: children end on their own. Keep their `sessionID`s addressable until the summary is written, so a late finding resumes the right child instead of rediscovering the file.

## MUST NOT

- The Lead does not edit product files along this path; a fix that survives review goes back to the child that owns the file, or to a fresh child when that one cannot be resumed.
- Never copy the detection criteria into every brief and let the copies drift — the skill is the single source, the brief points at it.
- Never dispatch `oracle` or `librarian` to edit: both are read-only.
</command-instruction>

<user-request>
$ARGUMENTS
</user-request>
