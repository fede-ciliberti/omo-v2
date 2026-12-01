# Orchestration

The orchestration loop is **native**. The plugin adds no engine, no task system and no
second todo list; it adds the agents that work the loop and a thin bridge that carries work
across sessions in `.omo/boulder.json`.

```mermaid
flowchart TB
    User(("You"))
    Host["OpenCode: /goal, plan agent,<br/>todowrite, subagent, permissions"]
    Bridge["Plugin bridge:<br/>/start-work, /ulw-execute,<br/>/stop-continuation"]
    Roster["OMC agents:<br/>sisyphus, atlas, prometheus,<br/>oracle, librarian, explore, ..."]

    User -->|"prompt or /goal"| Host
    User -->|"/start-work or /ulw-execute"| Bridge
    Bridge -->|"writes .omo/boulder.json,<br/>sets /goal, switches to atlas"| Host
    Host -->|"delegates"| Roster
    Roster -->|"results, checkboxes"| Host
    Bridge -.->|"execution succeeded + goal complete"| Host
```

## The native loop

| Step | Primitive | Who owns it |
| --- | --- | --- |
| Set the objective | `/goal` | OpenCode |
| Write the plan | `plan` agent → `.omo/plans/*.md` | OpenCode (`prometheus` is the plugin's constrained planner) |
| Track units of work | `todowrite` | OpenCode |
| Delegate a unit | `subagent` | OpenCode |
| Decide what may be touched | permission rules | OpenCode, with per-agent rules registered by the plugin |
| Compress a long session | compaction | OpenCode |

`todowrite` is the host's tracker and the host gates it off by default on OpenCode v2.4.3:
opt in with `experimental.todo: true` in `opencode.json` or `OPENCODE_FLAGS=todo`.

The plugin's contribution to the loop is the roster that uses those primitives well, plus
the plan-write boundary: `prometheus` has `edit` denied everywhere except `.omo/plans/**`
and `subagent` denied outright, so a planner cannot implement.

## The boulder bridge

Three commands, one state file. The bridge is the **single writer** of `.omo/boulder.json`;
the agents only ever edit the plan.

| Command | Arguments | Effect |
| --- | --- | --- |
| `/start-work` | `[plan-name]` `[--worktree <path>]` | Select or create the boulder work, switch the session to `atlas`, set the native goal from the plan, and prompt once |
| `/ulw-execute` | `[plan-name]` `[--worktree <path>]` `[--make-pr]` `[--ship]` | Same as `/start-work`, with a delivery mode |
| `/stop-continuation` | — | Clear the goal, interrupt the session with no queued turn, and mark the work `paused` |

Delivery modes:

- **direct** (default): work in place, no pull request.
- **`--make-pr`**: deliver the work as a pull request from a task-owned worktree and hand
  off with the PR URL; merge only when you ask.
- **`--ship`**: implies `--make-pr`; stay on the job until the PR passes CI and review and
  is merged.

### What the bridge writes

`.omo/boulder.json` is a multi-work registry:

```jsonc
{
  "schema_version": 2,
  "active_work_id": "user-auth-1723...",
  "works": {
    "user-auth-1723...": {
      "work_id": "user-auth-1723...",
      "active_plan": "/abs/path/.omo/plans/user-auth.md",
      "plan_name": "user-auth",
      "status": "active",            // active | completed | paused | abandoned
      "started_at": "2026-11-30T12:00:00Z",
      "session_ids": ["ses_..."],
      "worktree_path": "/abs/path/to/worktree"  // omitted when working in place
    }
  }
}
```

`active_plan` is absolute, so worktree path resolution never depends on the current
directory. The plan file stays the only progress record: progress is read from its
checkboxes, never from a second parse stored in the state.

### Completion

On a turn-completion event (`session.execution.succeeded`, with `session.idle` as a fallback)
the bridge completes the boulder work and clears the native goal only when
all three hold:

1. the native goal reports `complete`;
2. every top-level plan checkbox is `[x]`;
3. the plan's final verification wave is approved.

An open checkbox means the bridge does nothing and the work continues. That asymmetry is
deliberate: a plan that is not finished cannot be closed by a premature goal.

### Resuming across sessions

Nothing is lost when a session dies mid-plan. Run `/start-work` or `/ulw-execute` again; the
bridge reads `.omo/boulder.json`, resumes the work recorded for this session, and the goal
is rebuilt from the plan checklist. Works recorded for other sessions are ignored.

## Writing a good plan

The plan is a markdown file under `.omo/plans/` whose executable items are column-zero
checkboxes:

```markdown
# Add session expiry

## TODOs

- [ ] 1. Add the expiry column and migration
- [ ] 2. Reject expired sessions in the auth middleware
- [ ] 3. Cover both paths with tests

## Final Verification Wave

- [ ] Run `bun test` and the typecheck; attach the output.
```

Three rules make the bridge and the executor work:

- **One top-level checkbox per unit of work.** Nested detail is fine; the bridge counts
  top-level boxes.
- **Each item names its verification.** A unit without an executable check cannot be
  approved.
- **The final wave is explicit.** Completion requires it.

## When to use what

| Situation | Approach |
| --- | --- |
| Small change you can state in a sentence | Just prompt; let `sisyphus` handle it |
| Work that needs a written, reviewable plan | Plan agent (or `prometheus`), then `/ulw-execute` |
| A long objective that must survive compaction | `/goal`, then work normally |
| Work that must span sessions or land as a PR | `/start-work` or `/ulw-execute --make-pr` |

### The packaged discipline skills

`ulw-plan`, `ulw-execute` and `ulw-research` ship in `packages/shared-skills/skills`
alongside `review-work`, `git-master` and the rest of the bundle.
`prometheus` is instructed to load `ulw-plan` before planning. They describe the planning
and review discipline the OMC roster follows; they are skills, not a separate engine, and
every primitive they name (`todowrite`, `subagent`, `shell`, the native goal) is the host's.

The packaged slash commands live in `.agents/command` (`hyperplan`, `refactor`, `publish`,
`handoff`, `security-research`, `remove-deadcode`, …) and are staged to
`dist/content/commands` at build time.

## Further reading

- [Overview](./overview.md)
- [Features reference](../reference/features.md)
- [Native coverage matrix](../parity-matrix.md)
