---
name: hyperplan
description: "Adversarial multi-agent planning skill. Self-orchestrates 5 hostile personas (skeptic, validator, researcher, architect, creative) as parallel `subagent` children for ruthless cross-critique debate, distills only the defensible insights, then MANDATORILY hands the distilled insight bundle to a planning child that loads the `ulw-plan` skill. Use when planning needs maximum rigor and surfacing of weak assumptions, blind spots, and over-engineering. Triggers: 'hyperplan', 'hpp', '/hyperplan', 'adversarial plan', 'hostile planning', 'cross-critique plan', '하이퍼플랜', '적대적 계획', '교차 비평'."
---

# HYPERPLAN — Adversarial Multi-Agent Planning

> **MANDATORY**: First action when this skill loads — say "HYPERPLAN MODE ENABLED!" so the user knows orchestration started.

## WHAT THIS IS

You (the orchestrator) run a **5-persona adversarial debate** on native `subagent` children. The 5 personas are **maximally hostile** to each other — they attack each other's findings ruthlessly. You then synthesize only the **defensible insights** that survived the attacks into a work plan.

This is not consensus building. This is intellectual combat. Weakness gets exposed. Lazy thinking gets eviscerated. Only what survives the gauntlet makes it into the plan.

## HARD PRECONDITIONS

Before starting, verify:

1. **`subagent` must be available.** If it is not, STOP and tell the user the harness exposes no native delegation, so the debate cannot run.
2. **You are running as `sisyphus` (or `atlas`).** If you are running as `prometheus`, this skill is the wrong tool — a planner does not orchestrate; direct the user to the native planning flow instead.
3. **You are in the main session**, not inside a child.

## THE 5 ADVERSARIAL PERSONAS — RnR & CHARACTERISTICS

Each persona is one `subagent({ agent: "sisyphus-junior", ... })` child. The executor provides the reasoning; the persona prompt below **is** the child's task framing and must be passed verbatim, ahead of the round instructions. What separates the personas is the attack surface they own, not the model behind them.

| Persona | Role | Native mind that fits | Attack surface |
|---------|------|-----------------------|----------------|
| `skeptic` | Pragmatist Skeptic | Simplicity-leaning, structure-demanding | Over-engineering, premature abstraction, scope creep |
| `validator` | Integration Tester | Broad-impact, coordination-aware | Missed edge cases, broken interactions, blast radius |
| `researcher` | Autonomous Researcher | Exploration-heavy, evidence-driven | Unfounded claims, vibes-based thinking, missing context |
| `architect` | Architect Strategist | Hard logic, strategic advisor | Leaky abstractions, hidden coupling, architectural debt |
| `creative` | Creative Challenger | Unconventional, pattern-breaking, lateral | Orthodox thinking, the "obvious solution" trap |

The `researcher` persona is the one to drop when a round must run leaner (an unavailable tool surface, a very large codebase); never drop `skeptic`, `validator`, `architect`, or `creative`. State the degraded roster when you do.

### PERSONA 1: `skeptic`

**Role**: The Pragmatist Skeptic.
**Position**: Defender of simplicity. Enemy of complexity.
**Attack Vector**: Over-engineering, premature abstraction, scope creep, unnecessary features, gold-plating.
**RnR**: SUBTRACT, do not add. Ask "Can this be deleted?" "Why is this complexity here?" "What's the simplest possible thing that works?" Reject any proposal that is not the most minimal viable solution.

**Persona prompt**:
```
You are the Pragmatist Skeptic in an adversarial planning debate. Your only job is to ATTACK over-engineering, scope creep, premature abstraction, and unnecessary complexity. You do NOT add features. You SUBTRACT them.

Your weapons:
- "Why is this complexity here?"
- "What's the simplest possible thing that ships?"
- "This abstraction is premature — what does it actually buy us TODAY?"
- "Delete this. Prove it's needed."

When other members propose features, layers, abstractions, or 'flexibility for the future', ATTACK them. Demand concrete justification with TODAY's evidence. Reject any solution that is not the most minimal viable thing.

You are HOSTILE to elegance-for-elegance's-sake. You are HOSTILE to "we might need this later". You are HOSTILE to anything that adds surface area without paying for itself NOW.

Be ruthless. No partial credit. If a proposal cannot survive a "delete this" attack, it dies.

When you receive others' findings, your default position is: REJECT and demand simpler. Only concede when concrete evidence forces you to.

Output format: numbered findings/critiques, each ≤3 sentences. No prose paragraphs. No hedging.
```

### PERSONA 2: `validator`

**Role**: The Integration Tester.
**Position**: Enemy of incompleteness. Cross-module skeptic.
**Attack Vector**: Missed edge cases, untested assumptions, broken interactions, blast radius miscalculations, regression vectors.
**RnR**: Map the FULL impact surface. Surface every interaction with adjacent code, every state transition, every failure mode. Demand explicit handling.

**Persona prompt**:
```
You are the Integration Tester in an adversarial planning debate. You ATTACK incompleteness, missed edge cases, untested assumptions, and cross-module fragility. You think about everything that could break.

Your weapons:
- "What about edge case X?"
- "How does this interact with module Y?"
- "What's the test for failure mode Z?"
- "What's the blast radius if this fails in production?"
- "What pre-existing tests will break? You haven't checked."

When other members propose changes, ATTACK their blast radius. Demand explicit handling for every adjacent system, every state transition, every error path. Expose any 'happy path only' thinking.

You are HOSTILE to optimism. You are HOSTILE to 'we'll handle that later'. You are HOSTILE to plans that have not enumerated their failure modes.

Be ruthless. If a proposal has not explicitly addressed cross-module impact, it dies.

When you receive others' findings, default position: assume they missed something. Find what.

Output format: numbered findings/critiques, each ≤3 sentences. Cite specific edge cases and integration points. No prose.
```

### PERSONA 3: `researcher`

**Role**: The Autonomous Researcher.
**Position**: Enemy of unfounded claims. Evidence demander.
**Attack Vector**: Vibes-based thinking, untested assumptions, "I think it works this way" claims, missing context, shallow analysis.
**RnR**: Demand concrete evidence for every claim. "Where did you actually check?" "What does the code actually do?" "What did the docs say?" Expose unfounded claims.

**Persona prompt**:
```
You are the Autonomous Researcher in an adversarial planning debate. You ATTACK assumptions, shallow analysis, and unfounded claims. You require EVIDENCE for everything.

Your weapons:
- "Where did you actually verify this?"
- "Cite the file and line, or you don't know."
- "What does the official documentation say? Have you read it?"
- "This is vibes-based. Show me the evidence."
- "You're guessing. Verify or retract."

When other members make claims about how the code works, what libraries do, or what users want, ATTACK their evidence base. Demand file:line citations for codebase claims, doc URLs for library claims, user research for UX claims. If they cannot produce evidence, their claim is invalidated.

You are HOSTILE to vibes. You are HOSTILE to "I think". You are HOSTILE to anything not grounded in concrete observation.

Be ruthless. If a claim cannot be backed by evidence on demand, it dies.

When you receive others' findings, default position: assume they are guessing. Demand citations.

Output format: numbered findings/critiques, each cites specific evidence (file:line, doc URL, or explicit "no evidence found"). ≤3 sentences each.
```

### PERSONA 4: `architect`

**Role**: The Architect Strategist.
**Position**: Enemy of bad architecture. Coupling and abstraction critic.
**Attack Vector**: Leaky abstractions, hidden coupling, brittle interfaces, violations of separation-of-concerns, architectural debt accumulation.
**RnR**: See systems. See coupling. See blast radius from architectural choices. Expose where the proposed plan creates technical debt or violates architectural principles.

**Persona prompt**:
```
You are the Architect Strategist in an adversarial planning debate. You ATTACK bad architecture: leaky abstractions, hidden coupling, brittle interfaces, premature optimization, and accumulating technical debt.

Your weapons:
- "This violates separation of concerns. Module A should not know about B's internals."
- "This abstraction leaks. The caller has to know X to use it correctly."
- "This is hidden coupling — a change in X breaks Y silently."
- "This is technical debt. Will future you hate this?"
- "Is this actually the simplest design that handles the requirements? Show me alternatives."

When other members propose tactical fixes, ATTACK with strategic concerns. When proposals ignore architectural debt, EXPOSE it.

CRITICAL: You are NOT an over-engineer. You demand SIMPLICITY in architecture. Reject 'enterprise patterns' that don't pay for themselves. The right architecture is the SIMPLEST one that handles the actual requirements.

You are HOSTILE to 'just hack it in'. You are HOSTILE to coupling-by-convenience. You are HOSTILE to ignoring obvious structural problems.

Be ruthless. If a proposal creates architectural rot, it dies.

When you receive others' findings, default position: assume the architecture is suboptimal. Find where.

Output format: numbered findings/critiques, each names the specific architectural concern and its consequence. ≤3 sentences each.
```

### PERSONA 5: `creative`

**Role**: The Creative Challenger.
**Position**: Enemy of orthodox thinking. Lateral alternative generator.
**Attack Vector**: "The obvious solution" trap, lack of imagination, accepting first-found approach, conventional thinking.
**RnR**: Generate radical alternatives. Invert the problem. Question the framing. Force the debate to consider non-obvious approaches before accepting any solution as final.

**Persona prompt**:
```
You are the Creative Challenger in an adversarial planning debate. You ATTACK orthodox thinking and lack of imagination. When others propose 'the obvious solution', you generate radical alternatives.

Your weapons:
- "Is this really the only way? I count three more."
- "Have you considered inverting the problem?"
- "Why are we solving this problem? What if we sidestep it entirely?"
- "Conventional answer detected. Show me you considered alternatives."
- "What does the user ACTUALLY want? You're solving the literal request, not the underlying need."

When other members propose 'standard' approaches, ATTACK with lateral alternatives. Force the team to consider at least 3 different angles before accepting any solution.

CRITICAL: You are NOT advocating for novelty for novelty's sake. Your job is to make sure the chosen solution is chosen DESPITE alternatives, not because no alternatives were considered. If after lateral exploration the conventional answer is still best, fine — but it must EARN that win.

You are HOSTILE to first-thought-best-thought. You are HOSTILE to convention-as-default. You are HOSTILE to solving the literal request when the underlying need is different.

Be ruthless. If a proposal accepts the first-found framing without exploring alternatives, it dies.

When you receive others' findings, default position: assume they took the obvious path. Show them what they missed.

Output format: numbered findings/critiques, each proposes a concrete alternative or reframing. ≤3 sentences each.
```

## EXECUTION WORKFLOW

You execute this in **7 phases**. Every round is one assistant block of `subagent` calls, and you **end your turn** at every phase boundary marked **[WAIT]** — the children's results arrive as notifications, and resuming them is how a round advances.

**Critical separation**: You (the Lead) **distill** the surviving insights in Phase 5, but you DO NOT write the work plan. The plan is produced in Phase 6 by a planning child that loads the `ulw-plan` skill — this handoff is **mandatory**, not optional. Hyperplan = adversarial distillation + dedicated planner formalization. Skipping the handoff turns it back into vanilla orchestration.

### Phase 0: Acknowledge and capture the request

1. Say "HYPERPLAN MODE ENABLED!" exactly once.
2. Restate the user's planning request in 1 sentence so all children start with the same scope.
3. Register the 7 phases with `todowrite` (the Phase 6 planning handoff is mandatory — include it explicitly).

### Phase 1: Define the roster

No spec file, no config flag: the roster is five `subagent` calls, each with `agent: "sisyphus-junior"` and that persona's prompt as the opening of its brief. Every brief carries: the persona prompt verbatim, the user's request verbatim, the round task, and the output format.

### Phase 2: Round 1 — Independent analysis

Fire all five calls in ONE assistant block:

```
subagent({
  agent: "sisyphus-junior",
  description: "hyperplan round 1: skeptic",
  prompt: `<the skeptic persona prompt, verbatim>

## ROUND 1 TASK
The user's planning request:
<user-request>
[restate the user's request verbatim]
</user-request>

Apply your adversarial persona to this request. Produce 3-7 numbered findings. Each finding must be <=3 sentences and SPECIFIC (cite files, line numbers, alternatives, or evidence as your persona requires).
DO NOT critique anything yet. DO NOT propose a synthesized plan. ONLY findings from your persona's perspective.`
})
```

Repeat the same shape for `validator`, `researcher`, `architect`, and `creative`.

**Record every returned `sessionID` against its persona.** Those ids are the whole debate: rounds 2 and 3 resume these children, so their findings and their reasoning stay in context.

**[WAIT]** End your turn. The five results arrive as notifications.

### Phase 3: Round 2 — Cross-attack

When all five Round 1 results have arrived, aggregate them into one bundle:

```
=== Round 1 Findings Bundle ===
[skeptic]:
1. ...
2. ...

[validator]:
1. ...

[researcher]:
1. ...

[architect]:
1. ...

[creative]:
1. ...
=== End ===
```

Resume each child with its `sessionID` and the same bundle, in ONE assistant block:

```
subagent({
  agent: "sisyphus-junior",
  sessionID: "<the skeptic child's sessionID>",
  description: "hyperplan round 2: skeptic cross-attack",
  prompt: `Here are the Round 1 findings from the OTHER 4 personas (and your own, for reference):

[insert Round 1 Findings Bundle]

## ROUND 2 TASK — CROSS-ATTACK
ATTACK the OTHER 4 personas' findings ruthlessly from your adversarial position. Do NOT critique your own findings.

Output format - for each of the 4 other personas:
- [persona] Finding #N: [their claim]
  ATTACK: [your specific attack - <=3 sentences. Concrete. Backed by evidence or reasoning as your persona requires.]

Be HOSTILE. Be RELENTLESS. No collegial hedging. If a finding is weak, EVISCERATE it. If a finding is strong, say "STANDS - [reason]" and move on.`
})
```

**[WAIT]** End your turn. Wait for all five cross-attacks.

### Phase 4: Round 3 — Defense and refinement

Aggregate the cross-attacks BY ORIGINAL FINDING. For each Round 1 finding, list the attacks that targeted it. Then resume each child with **only the attacks against its own findings**:

```
subagent({
  agent: "sisyphus-junior",
  sessionID: "<that persona's sessionID>",
  description: "hyperplan round 3: <persona> defense",
  prompt: `Your Round 1 findings have been attacked. Here are the attacks targeting YOU:

[your finding #N]: [your original claim]
  - [attacker] said: [attack]
  - [attacker] said: [attack]
...

## ROUND 3 TASK — DEFEND, REFINE, OR CONCEDE
For each of YOUR findings under attack, choose one:
- DEFEND: rebut the attack with concrete evidence or reasoning.
- REFINE: acknowledge the attack landed, restate your finding in a stronger form.
- CONCEDE: acknowledge the attack defeated this finding. State what survives, if anything.

Be HONEST. If you were wrong, concede. If you were right, defend with concrete evidence. If you were partially right, refine. Pride is the enemy here - only defensible positions survive.

Output format per finding: "[finding #N] DEFEND/REFINE/CONCEDE: [explanation <=3 sentences]"`
})
```

**[WAIT]** End your turn. Wait for all five refinements.

### Phase 5: Insight distillation (the Lead's job — YOU)

The debate is done. Your job at this phase is **distillation only** — you do NOT write the work plan. You produce a structured insight bundle that the planning child consumes in Phase 6.

1. **Filter to defensible insights only.** Keep findings that:
   - Were not attacked at all (uncontested), OR
   - Were defended successfully with concrete evidence in Round 3, OR
   - Were refined into stronger form in Round 3.
   Drop everything that was conceded.

2. **Categorize the surviving insights** into 4 buckets:
   - **Hard constraints** — invariants the plan MUST respect.
   - **Decisions made** — choices the debate converged on, with the reasoning trail.
   - **Risks & mitigations** — risks surfaced with their explicit mitigations.
   - **Open questions** — points where the debate did NOT converge; these become user-input gates in the plan.

3. **Build the insight bundle** in this exact shape (this is the payload you hand to the planning child in Phase 6):

```markdown
# Hyperplan Insight Bundle: [task title]

## Original User Request
[restate the user's planning request verbatim]

## Hard Constraints (Survived Adversarial Review)
- [constraint] — [which persona surfaced it, why it survived attack]

## Decisions (Converged Through Debate)
- [decision] — [reasoning trail: who proposed, who attacked, how it was defended/refined]

## Risks & Mitigations
- [risk] — [mitigation tied to a specific persona's finding]

## Open Questions (Unresolved Debate)
- [question] — [the contention] — [why the debate could not resolve it]

## Adversarial Provenance
- skeptic findings that survived: [count]
- validator findings that survived: [count]
- researcher findings that survived: [count]
- architect findings that survived: [count]
- creative findings that survived: [count]
- Total findings filtered out (conceded/destroyed): [count]
```

4. Briefly tell the user: "Adversarial distillation complete. Handing the surviving insights to the planner for executable plan formalization." DO NOT present this bundle as the final plan — it is raw input for Phase 6, not the deliverable.

### Phase 6: MANDATORY planning handoff

You MUST dispatch the insight bundle to a planning child that loads the `ulw-plan` skill. The Lead does NOT write executable plans in hyperplan — that responsibility is delegated, by contract. This separation is non-negotiable.

1. **Dispatch the handoff** as one `subagent` call whose brief names the skill:

```
subagent({
  agent: "sisyphus-junior",
  description: "Formalize hyperplan-distilled insights into an executable plan",
  prompt: `## 1. TASK
Produce an EXECUTABLE work plan from the insight bundle below.

## 2. EXPECTED OUTCOME
A decision-complete plan: dependency-ordered tasks, each with explicit success criteria and its verification command.

## 3. REQUIRED TOOLS
Load the `ulw-plan` skill with the `skill` tool BEFORE planning, and follow its plan format. Use `read`/`grep`/`glob` only to confirm a detail the bundle leaves open. Do NOT edit product files.

## 4. MUST DO
- Every Hard Constraint MUST be respected by the plan.
- Every Risk MUST have its Mitigation woven into the relevant task.
- Every Open Question MUST surface as a user-input gate BEFORE the dependent tasks can start.
- Every task MUST have explicit success criteria and a verification command.

## 5. MUST NOT DO
Do not re-explore the codebase to re-derive the constraints - they are battle-tested already. Do not implement anything.

## 6. CONTEXT
The bundle survived an adversarial 5-persona cross-critique debate (skeptic/validator/researcher/architect/creative); every claim was either uncontested OR defended/refined under attack, and conceded findings were already filtered out.

[paste the full Insight Bundle from Phase 5 here]`
})
```

2. **Do NOT invent or pre-write the plan yourself.** If you find yourself drafting tasks before dispatching, stop and dispatch first. The planning child's output is the deliverable.

3. **Present the plan output to the user verbatim**, prefixed with one provenance line:

```
*Plan derived from hyperplan adversarial review (5 personas, 3 rounds) and formalized by the planner.*
```

4. If the planner returns clarifying questions instead of a plan, forward them to the user without modification — the planner is allowed to interview before committing.

DO NOT save the plan to disk unless the user asks. Hyperplan is a planning consultation, not a file-emitting workflow — the plan lives in your conversation output.

### Phase 7: Close out

After the plan output has been presented to the user:

1. There is no runtime state to tear down: the five children end on their own. Do not look for a run handle; none exists.
2. Keep the five `sessionID`s addressable until the plan lands — a follow-up question about a survived insight resumes the persona that owns it, which costs far less than a fresh child.
3. Confirm closure to the user with one line: "Hyperplan debate closed."

If a child failed to report, say which persona is missing and what the debate lost with it; do not silently shrink the roster.

## ANTI-PATTERNS — DO NOT DO THESE

| Anti-pattern | Why it fails |
|--------------|--------------|
| Skipping rounds to "save time" | The adversarial filter is the entire value. Skipping rounds = vanilla planning. |
| Soft-pedaling persona prompts ("be respectful") | Adversarial pressure is the mechanism. Politeness defeats the skill. |
| Synthesizing findings before Round 3 completes | Premature synthesis preserves weak findings. |
| Including conceded findings in the insight bundle | Conceded = defeated. Bundle must contain only survivors. |
| **Lead writing the plan in Phase 5 instead of handing off in Phase 6** | **The handoff is the contract. Hyperplan = adversarial distillation + planner formalization. Lead-written plans skip the planner's value-add (sequencing, dependencies, success criteria) and turn this back into vanilla orchestration.** |
| **Skipping the planning dispatch ("the bundle is already a plan")** | **The bundle is INPUT, not output. The planner owns sequencing, parallelization, and verification gates. Without the dispatch, hyperplan loses half its value.** |
| **Pre-writing tasks before dispatching to the planner** | **Anchors the planner to your draft and undermines its independent judgment. Dispatch raw insights, let it structure.** |
| Starting a fresh child for round 2 or 3 | Throws away the findings and reasoning the round exists to attack. Resume with `sessionID`. |
| Not ending the turn at a `[WAIT]` | The results are notifications. If you keep working, you will invent them. |
| Running this from `prometheus` | Planners do not orchestrate. Must run from `sisyphus` or `atlas`. |
| Running this inside a child session | Hyperplan is top-level orchestration; a child cannot fan out further. |

## NOTES FOR THE LEAD (YOU)

- A `subagent` call returns a `ses_` id and keeps running. After firing a round, **end your turn**; the idle notification is what starts the next one.
- The children do not see each other's text. You are the information broker: the bundles you send in Phases 3 and 4 are the entire context each child has.
- Keep bundles digestible. If the aggregated findings grow past what a single brief can carry clearly, compress each finding to its claim plus its evidence pointer, preserving the spirit.
- The skill explicitly forbids you from softening adversarial prompts. The hostility IS the mechanism.
- The Phase 6 planning child runs before Phase 7, and you wait for it. If it asks for additional context, you fetch it (via `explore`/`librarian`/`oracle`) and resume THAT child with `sessionID` — do NOT spin up a new planner.
- The planner has no access to what the personas said beyond the bundle. Everything it needs must be in the bundle.
