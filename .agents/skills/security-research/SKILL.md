---
name: security-research
description: "Exploitability-driven security research skill. Orchestrates 3 vulnerability hunters and 2 PoC engineers as parallel `subagent` children to audit a codebase, prove exploitability, classify root causes, and calibrate severity by actual exploitability. Use for security review, vulnerability research, exploitability audit, pre-release security check, threat model validation, and `/security-research`. Triggers: 'security-research', 'security research', 'security review', 'vulnerability audit', 'exploitability audit', '보안 리뷰', '취약점 감사'."
---

# Security Research — Parallel Vulnerability Audit

Use this skill to run a parallel security audit that separates real exploitability from generic concern. You dispatch 3 vulnerability hunters and 2 PoC engineers as independent `subagent` children.

## Hard Preconditions

Before starting, verify:

1. `subagent` is available. If not, stop and tell the user the harness exposes no native delegation, so the parallel audit cannot run.
2. You are in the main session, not inside a child.
3. You have a concrete target: repository, diff range, PR, release candidate, path list, or threat surface.

If the user provided no target, audit the current repository and current branch diff against its upstream or merge base. If there is no diff, audit the security-sensitive surfaces in the working tree.

## Severity Standard

Use these references as the scoring frame:

- CWE for root-cause weakness classification: https://cwe.mitre.org/
- OWASP WSTG for test methodology: https://devguide.owasp.org/en/06-verification/01-guides/01-wstg/
- OWASP ASVS for control verification: https://owasp.org/www-project-application-security-verification-standard/
- CVSS v4.0 for exploitability and impact scoring: https://www.first.org/cvss/v4.0/specification-document

Rules:

- No severity without an attack path.
- No critical or high finding without concrete exploit preconditions and impact.
- Keep CWE category separate from severity.
- Prefer a small, reproducible PoC over theoretical language.
- Never run destructive exploits against real services or third-party systems.
- Use local fixtures, toy payloads, dry runs, or static proof when real execution would be unsafe.

## Roster

The roster is five `subagent` calls, each with `agent: "sisyphus-junior"` and a role prompt that opens its brief. Each child owns one attack surface and reports evidence, not opinion.

| Child | Role | Mandate |
|-------|------|---------|
| `surface-hunter` | Attack-surface mapper | Map entry points, trust boundaries, and reachable attack surfaces. |
| `auth-data-hunter` | Auth and data hunter | Hunt auth, authorization, data isolation, injection, and secret handling flaws. |
| `runtime-supply-hunter` | Runtime and supply-chain hunter | Hunt filesystem, subprocess, archive, dependency, hook, MCP, and config risks. |
| `poc-engineer-a` | PoC engineer | Build minimal PoCs for the strongest candidate findings. |
| `poc-engineer-b` | Independent falsifier | Independently reproduce, falsify, or downgrade candidate findings. |

Role prompts (passed verbatim as the opening of each brief):

- `surface-hunter`: "You map attack surface. Enumerate entry points, trust boundaries, attacker-controlled inputs, data sinks, privilege transitions, and sensitive assets. Return evidence with file paths and exact functions. Do not assign severity unless you can name an attack path."
- `auth-data-hunter`: "You hunt auth, authorization, tenant/data isolation, injection, SSRF, credential exposure, and confused-deputy flaws. Reason from attacker capability to impact. Return only findings with concrete exploit preconditions, CWE candidates, and verification steps."
- `runtime-supply-hunter`: "You hunt filesystem, subprocess, archive extraction, dependency, hook execution, MCP, config, and environment-variable risks. Check path traversal, command injection, unsafe downloads, permission boundaries, and supply-chain assumptions. Cite file paths and commands used."
- `poc-engineer-a`: "You build minimal safe PoCs for candidate findings. Use toy inputs and local-only execution. Your job is to prove or disprove exploitability, not to broaden scope. Report exact reproduction steps and expected output."
- `poc-engineer-b`: "You independently reproduce candidate findings and try to falsify them. Downgrade anything without a working path. If a PoC is unsafe to run, design a safe static or dry-run proof and explain the limit."

If a persona's mandate does not fit the target (for example a repo with no subprocess surface), say so and keep the roster at five anyway: the hunter then reports "no candidates in this surface" with the evidence that it looked. Never run the audit with fewer than five children.

## Workflow

### Phase 0: Scope and Baseline

Collect:

- Target scope and reason for audit.
- Branch, base ref, diff, and changed files if this is a change review.
- Security-sensitive directories and files if this is a full-repo audit.
- Existing tests and commands that exercise relevant surfaces.
- Any user-stated constraints, such as no network calls or no destructive tests.

Use `grep`, `glob`, `read`, `shell` (for `git diff`/`git log`) and existing tests before assigning work.

### Phase 1: Independent Hunter Pass

Fire the 3 hunters in ONE assistant block:

```
subagent({
  agent: "sisyphus-junior",
  description: "security hunt: surface",
  prompt: `<the surface-hunter role prompt, verbatim>

## 1. TASK
Audit target: {target summary}

## 2. EXPECTED OUTCOME
A candidate list; each candidate carries title, affected file/function, attacker capability, attack path, impact, CWE candidate, exact evidence, and a safe verification idea.

## 3. REQUIRED TOOLS
`read`, `grep`, `glob`, `shell` for git and test commands. Read-only: do NOT modify the tree.

## 4. MUST DO
Reject generic hardening advice. Return only candidates with a plausible attack path.

## 5. MUST NOT DO
No destructive payloads, no requests against real or third-party services, no edits.

## 6. CONTEXT
{diff, file list, security-sensitive paths, known constraints}`
})
```

Repeat for `auth-data-hunter` and `runtime-supply-hunter`. Record every returned `sessionID` against its role: Phase 3 resumes these children.

**[WAIT]** End your turn. The three reports arrive as notifications.

### Phase 2: PoC Pass

Deduplicate the hunter candidates. Fire the 2 PoC engineers in ONE assistant block, each with the SAME strongest-candidate list so the second can falsify the first:

```
subagent({
  agent: "sisyphus-junior",
  description: "security poc: engineer a",
  prompt: `<the poc-engineer-a role prompt, verbatim>

## 1. TASK
Reproduce or disprove these candidate findings: {candidate list}

## 2. EXPECTED OUTCOME
Per candidate: reproduced, falsified, or unsafe-to-run; exact commands, fixtures, or static proof; observed output or the reason it fails; a severity recommendation from exploitability and impact; and a downgrade rationale where not reproduced.

## 3. REQUIRED TOOLS
`read`, `grep`, `shell` for local-only execution and toy inputs.

## 4. MUST DO
Stay inside the candidate list. Keep every payload local and minimal.

## 5. MUST NOT DO
No network calls to real systems, no destructive actions, no edits to product code.

## 6. CONTEXT
{target, constraints, and the hunter evidence for each candidate}`
})
```

**[WAIT]** End your turn and collect both PoC reports.

### Phase 3: Cross-Check

Resume all five children with their `sessionID`, in ONE assistant block, sending the PoC results back to each:

```
subagent({
  agent: "sisyphus-junior",
  sessionID: "<that child's sessionID>",
  description: "security cross-check: surface",
  prompt: `PoC results for the candidates you saw:

{poc results}

## CROSS-CHECK TASK
Answer from your role:
- Which findings survive?
- Which findings should be downgraded or removed?
- What remediation is smallest and specific?
- What regression test would prevent recurrence?`
})
```

**[WAIT]** End your turn and collect all five verdicts.

### Phase 4: Final Report

Produce this report:

```markdown
## Security Research Result

### Verdict
PASS | PASS WITH FINDINGS | BLOCK

### Scope
- Target:
- Base/diff:
- Commands run:

### Findings
| Severity | Title | CWE | Exploitability | Impact | PoC | Fix |
|----------|-------|-----|----------------|--------|-----|-----|

### Finding Details
For each finding:
- Evidence:
- Attack path:
- PoC:
- Severity rationale:
- Minimal fix:
- Regression check:

### Downgraded or Rejected Candidates
| Candidate | Reason |
|-----------|--------|

### Residual Risk
- What was not tested and why.
```

## Output Rules

- Lead with the verdict.
- Do not bury blocking issues.
- Do not report speculative findings as vulnerabilities.
- Do not claim CVSS precision unless you actually scored the metrics.
- Include exact file paths and commands for every surviving finding.
- If no findings survive PoC, say that plainly and list residual risk.
- State the roster that actually reported: a child that failed to answer is declared, never papered over.
