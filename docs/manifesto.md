# Manifesto

The principles behind oh-my-opencode, an OpenCode v2 plugin.

The plugin is small on purpose. A host already knows how to plan, delegate, track todos,
enforce permissions and compact a session. The interesting work is not re-implementing those
primitives; it is writing the agents that use them well.

---

## Human intervention is a failure signal

**HUMAN IN THE LOOP = BOTTLENECK**

Think about autonomous driving. When a human has to take over the wheel, that is not a
feature. It is a failure of the system.

When you find yourself:

- fixing the agent's half-finished code,
- manually correcting obvious mistakes,
- guiding the agent step by step,
- repeating the same requirement,

that is not "human-AI collaboration". That is the agent failing at its job.

Every prompt in this repository is written against that premise: the agent should complete
the work without you babysitting it.

---

## Indistinguishable code

**Goal: code written by the agent should be indistinguishable from code written by a senior
engineer.**

Not "AI-generated code that needs cleanup". Not "a good starting point". The final,
production-ready change:

- follows the existing patterns exactly,
- handles errors without being asked,
- tests what actually needs testing,
- has no AI slop (over-engineering, unnecessary abstraction, scope creep),
- carries comments only where they earn their place.

If you can tell who wrote a commit, the agent has failed.

---

## Token cost versus productivity

Higher token usage is acceptable when it buys a multiple of productivity: parallel research,
independent verification, finishing without a return trip.

Unnecessary waste is not pursued. Cheaper models for simple work, no redundant exploration,
and stopping research once the context is sufficient are all part of the design. Token
efficiency matters, but not at the cost of the result.

---

## Minimize human cognitive load

**The human says what they want. Everything else is the agent's job.**

Two shapes, one contract:

**Plan first.** You state the intent. The planner explores the codebase, asks the questions
the code could not answer, surfaces the edge cases you had not considered, and writes a plan
you can read before anything is touched. You provide intent; the agent provides structure.

**Just do it.** You state the intent and let the orchestrator work: research, implement in the
project's own style, verify, continue until done. You provide intent; the agent handles the
rest.

In both shapes the human's job is to express the outcome, not to manage the mechanics.

---

## Predictable, continuous, delegatable

**The ideal agent works like a compiler: a specification goes in, working code comes out.**

### Predictable

Same patterns, same requirements, same constraints produce consistent output. Not random, not
surprising, not "creative" in ways you did not ask for.

### Continuous

Work survives interruption. A crashed session resumes from the plan checkboxes; the native
goal carries the objective across turns; the boulder state remembers which work belongs to
which session. The agent maintains state so you do not have to.

### Delegatable

Assigning work to the agent should feel like assigning it to a capable colleague: clear
acceptance criteria, independent verification, self-correction when something breaks, and
escalation only when it is genuinely needed. Complete work, not "mostly done".

---

## The core loop

```
Human intent → agent execution → verified result
       ↑                                ↓
       └──────── intervention only on true failure ────────┘
```

Everything here serves that loop:

| Piece | Purpose |
| --- | --- |
| Agent roster | Put the right temperament on each part of the job |
| Orchestrator doctrine | Delegate what is separable, verify what comes back |
| Planner boundary | A planner that cannot implement is a planner that plans |
| Native goal and todos | Continuation that survives a turn, a crash and a compaction |
| Permission rules | Make the boundary structural instead of aspirational |
| Boulder bridge | Carry the objective across sessions without hand-holding |
| Verification discipline | A worker's "done" is a claim, not evidence |

---

## What this means in practice

1. Describe what you want, at whatever level of detail you like.
2. Answer the questions the agent could not answer from the code.
3. Approve the plan, or let the agent proceed.
4. Walk away.
5. Come back to verified, production-ready work.

If that is not what happens, the system needs improving, not the user.

---

## The future being built

A world where human developers focus on **what** to build, where code quality is independent
of who or what wrote it, and where "prompt engineering" is as obsolete as compiler debugging.

The agent should be invisible: not hidden, but simply working. You flip the switch; the light
turns on. You do not think about the power grid.

---

## Further reading

- [Overview](./guide/overview.md)
- [Orchestration](./guide/orchestration.md)
- [Native coverage matrix](./parity-matrix.md)
