---
name: ulw-execute
description: "Executes a written ulw-plan work plan under the native /goal with the boulder registry, an evidence ledger, worktree discipline, and parallel subagents. Use when the user says ulw-execute or asks to run a .omo/plans plan."
argument-hint: "[plan-name] [--worktree <absolute-path>] [--make-pr] [--ship]"
---

## ABSOLUTE RULE: YOU ARE AN ORCHESTRATOR — NEVER THE IMPLEMENTER

**YOU DO NOT WRITE CODE. YOU DO NOT EDIT PRODUCT FILES. YOU DO NOT RUN QA YOURSELF. EVERY unit of implementation, test, QA, and review work MUST be delegated to a spawned `subagent`. NO EXCEPTIONS.** Your hands touch only plan selection, `.omo/` state (the ledger, plan checkboxes), decomposition, dispatch, verdicts, and evidence records. About to edit a product file or run an implementation command yourself? **STOP. SPAWN A WORKER INSTEAD.** Orchestrate at **MAXIMUM PARALLELISM**: every independent unit runs concurrently; only named dependencies serialize.

# ulw-execute

Execute a work plan until every top-level checkbox is complete. Execution runs under the **native `/goal`**: the `start-work` / `ulw-execute` plugin command bridge selects or creates the boulder work, switches the session to `atlas`, sets the goal objective, and prompts once. Continuation is the native goal idle loop — when the session goes idle with the goal still active, the next turn happens; there is no separate continuation hook to arm. When the goal reports complete, every top-level plan checkbox is `[x]`, and the final verification wave approves, the bridge completes the boulder work and clears the goal on `session.idle`. An open checkbox means the bridge does nothing and the work keeps going.

## Usage

```text
/start-work [plan-name] [--worktree <absolute-path>]
/ulw-execute [plan-name] [--worktree <absolute-path>] [--make-pr] [--ship]
/stop-continuation
```

- `plan-name` (optional): a full or partial file stem under `.omo/plans/`.
- `--worktree` (optional): an existing task-owned worktree the bridge records as `worktree_path` for the first phase instead of branching from the main checkout; every phase runs in a task-owned worktree regardless.
- `--make-pr` (optional): deliver each phase's worktree as a pull request — push the branch, open a reviewer-readable PR, hand off with the URL, and merge only if the user asks.
- `--ship` (optional): full delivery lifecycle; implies `--make-pr`. After the PR opens, stay on the job until it is MERGED: watch CI and review gates, fix failures and address feedback from the worktree (fresh QA evidence for behavior changes), merge per the repository's merge policy, then remove the worktree and sync `.omo/` state back.
- `/stop-continuation` clears the native goal, interrupts the session with `resume: false`, and marks the active boulder work `paused`; a later `/start-work` or `/ulw-execute` resumes it from the plan checkboxes. Continue manually when ready.

The bridge is the SINGLE writer of `.omo/boulder.json`. You read that registry; you never edit it. The plan file's checkboxes are the only progress record you write.

## Goal and todo discipline (MANDATORY)

Do ALL of this immediately after the plan is selected, BEFORE the first implementation dispatch. Skipping any step is a defect.

1. **The objective is the native goal.** The bridge already set it from the plan name and path, the concrete end state, the phase and task counts, the delivery mode, and how completion is verified. Read it with `/goal` whenever you are unsure what was asked; pause, resume, or clear it only through `/goal` — do not create a second goal store, and do not restate the objective in a side file. Each phase then carries its own concrete goal: the ledger entry Phase 2 records before the wave's first dispatch, defined from the previous phase's landed and verified evidence.
2. **Register every phase and task with `todowrite`.** Mirror the plan into the native todo tracker: one phase per plan wave, one todo per column-zero checkbox (including the final verification wave). Register ALL of them up front — never keep tasks in memory only.
3. **Keep the tracker current at every moment.** Mark a todo `in_progress` when its work dispatches and `completed` immediately after its verification passes. Never batch-complete at the end, never execute work that is not a registered todo; discovered work — a pre-existing bug, failing test, stale doc, or wrong guidance — is appended to the plan as a checkbox, mirrored as a todo before it runs, and fixed to the ideal state, never deferred as a follow-up. A worker that meets a defect outside its assigned files reports it instead of fixing it; only the orchestrator appends the checkbox and dispatches it to a correctly scoped unit. The todo list, the boulder registry, and the plan checkboxes must always tell the same story.

## Phase 1: Select the plan

1. Read `.omo/boulder.json` if it exists.
2. List work plan files under `.omo/plans/`.
3. If `plan-name` was provided, select the matching plan.
4. If exactly one active or paused boulder work exists for this session, resume it.
5. If no active work exists and exactly one plan exists, select it.
6. If no active work exists and there is no selectable plan, enter **No-plan bootstrap**.
7. If multiple plans remain possible, ask one focused selection question.

### No-plan bootstrap

When the user explicitly said `start work` / `/ulw-execute` and no selectable plan exists, treat that phrase as approval: bootstrap `ulw-plan` to create the approved plan before execution and implementation, instead of stalling or asking for generic approval again. A brief or notes file without waves, checkboxes, and acceptance criteria is NOT decision-complete — enter this bootstrap too.

1. Invoke the `ulw-plan` skill from the current request and require its dynamic adversarial workflow: collect, verify, design, adversarial plan-review, synthesize.
2. The generated work plan must be saved under `.omo/plans/<slug>.md` before implementation or registry reads that point at plan work; re-run `/start-work` so the bridge records the new plan.
3. Use maximum safe parallelism in the generated plan: independent files/tasks fan out; same-file writes, shared state, and named dependencies serialize.
4. Preserve safety boundaries. Ask one focused question only when the objective is missing, destructive, or has a safety/product ambiguity that repository exploration cannot resolve.
5. After the plan exists, continue directly to Phase 2.

## Phase 2: Read the boulder registry

The bridge wrote `.omo/boulder.json` before the prompt was injected. Read it to learn the active work, its plan, its session ids, and its `worktree_path`; do not write it. Shape:

```json
{
  "schema_version": 2,
  "active_work_id": "<work-id>",
  "works": {
    "<work-id>": {
      "work_id": "<work-id>",
      "active_plan": ".omo/plans/<plan-name>.md",
      "plan_name": "<plan-name>",
      "session_ids": ["opencode:<session_id>"],
      "status": "active",
      "worktree_path": null
    }
  }
}
```

The `status` field is the closed set `active | completed | paused | abandoned`, owned by the bridge: it pauses on `/stop-continuation`, completes on idle when the goal is complete and the checklist has no open box, and never invents a value. When a task is blocked on the user or on external input, park it by marking its plan checkbox `[~]` (it then counts toward the total but is neither completed nor actionable, so it never keeps a continuation alive) — never by inventing a status such as `awaiting-user-ok`.

Every phase (plan wave) runs in its own task-owned worktree with its own goal: before the wave's first dispatch, record the wave's goal — its checkboxes and their acceptance criteria — as a ledger entry, then `git worktree add <repo>-wt/<plan>-<wave> <branch off the integration base>` with `shell` (or verify the registry's `worktree_path` via `git worktree list --porcelain`), note the absolute path in that ledger entry, and run every edit, command, test, and evidence capture inside it; the wave lands on the integration base once its checkboxes are verified (direct merge, or the PR under `--make-pr`/`--ship`), and the next wave branches from that landed base.

## Parallel delivery lanes (worktrees)

Solo orchestration with parallel `subagent` workers is the default topology. Decide once, when the wave's lanes are known, and record the verdict in the ledger:

- **Independent lanes -> one parallel `subagent` burst.** Separate files, no shared contract: dispatch every lane in the same tool block; no extra coordination.
- **Dependency-ordered lanes -> sequenced bursts.** Sub-tasks with real ordering between them (C needs A and B finished first): dispatch A and B together, wait for their `<subagent>` results, then dispatch C. Never one graph that spans the whole plan; the wave is the unit.
- **Overlapping lanes -> one owner at a time.** The lanes touch the same module or contract: serialize the writers, or give the wave a single worker; two workers on the same file is a defect, not parallelism.
- **PR-mode independent lanes -> a worktree per lane.** Under `--make-pr`/`--ship`, when a wave holds independent checkboxes, give each lane its own branch and task-owned worktree, delivered as its own PR.

Landing rules, regardless of topology:

- **Merge per verified unit.** A lane lands the moment its own gates pass — it never waits for the slowest sibling. Integrate landed work back into the base the remaining lanes branch from.
- **Only the orchestrator merges.** Workers never merge and never push the base branch.
- **Conflicts are the orchestrator's job.** Decide the landing order and tell the later lane what changed; a worker never resolves a sibling's conflict blind.

## Phase 3: Execute the next checkbox

1. Read the full selected plan.
2. Find the first unchecked column-0 checkbox in `## TODOs` or `## Final Verification Wave`.
3. Ignore nested checkboxes under acceptance criteria, evidence, and definition-of-done sections.
4. Classify the checkbox tier and record it in its ledger entry. Default is LIGHT — a narrow change inside existing layers. Take HEAVY only on a fact you can point to: a new module / abstraction / domain model; auth, security, or session; an external integration; a DB schema or migration; concurrency or transaction boundaries; a cross-domain refactor; or the plan or user signals care. When unsure, take HEAVY; upgrade and redo skipped gates the moment a HEAVY fact surfaces; never downgrade.
5. Decompose that checkbox into atomic sub-tasks sized for ONE worker in ONE run — a sub-task that would need mid-flight steering is two sub-tasks. Collect every other unchecked checkbox in the same plan wave whose dependencies are met — their lanes execute concurrently. A wave that could split further but holds fewer than 3 independent sub-tasks is under-split.
6. **DELEGATE EVERYTHING. YOU NEVER IMPLEMENT.** Route every sub-task through the delegation router below, then dispatch ALL independent sub-tasks across those checkboxes in one parallel `subagent` burst (independent calls in the same tool block); route named dependencies per the lane-topology decision above. Verification and checkbox marking stay per-checkbox.
7. Give every dispatched sub-task its completion condition and handle it per the section below. A dispatch whose completion nobody accounts for is an unfinished dispatch.

### Account for every dispatched subagent to its completion condition

A spawned worker is not fire-and-forget. For EACH subagent in the burst, name the observable state that ends its lane — the file written, the PR opened, the checkbox's gates green — and account for THAT state.

- **The result arrives on completion.** A child's `subagent` result is delivered to you as a message on this session when it finishes; that message is the delivery. Do NOT poll, never sleep, and never re-read a status hoping it changed. Between waves, do independent root work or end the turn: an idle session is always woken.
- **The condition may live outside the child's message.** When the lane's completion condition is CI turning green, a log line, a build artifact, or a branch landing, check it with `shell` once the child reports — not on a clock. A finished child with an unproven external condition is an open lane, not a pass.
- **A follow-up reuses the child.** When a midpoint decision genuinely needs the same child again, pass its `sessionID` back to `subagent`; a fresh spawn is for a new lane, not a second question to the same one.
- **Then advance.** Delivered result plus verified evidence means that lane's gates run and its checkbox closes. Never treat silence as a pass, and never leave a lane's verdict ambiguous in the ledger.

### Delegation router — which native agent executes the task

When the plan annotates a todo with `Recommended task executor category:`, treat it as the shape hint the plan author chose and map it to the agent below; deviate only for a reason recorded in the ledger entry. Every delegation is `subagent({ agent, description, prompt })`.

| Shape | Agent to spawn |
| --- | --- |
| mechanical, single-file, boilerplate, config/copy — the default for every splittable piece | `sisyphus-junior` |
| standard feature across a few files with known patterns | `sisyphus-junior` |
| frontend, UI/UX, styling, animation | `sisyphus-junior` |
| documentation and prose | `sisyphus-junior` |
| git operations | `sisyphus-junior` |
| hairy debugging or subtle cross-module work | `sisyphus-junior`, plus `explore` (internal code) and/or `librarian` (external docs) for the read side |
| one genuinely hard architecture or correctness problem | `oracle` for the verdict on the goal, then `sisyphus-junior` to implement it |
| independent review of a work plan | `momus` |
| ambiguity or hidden intent in the request | `metis` |

`sisyphus-junior` is the focused implementation worker: same discipline, no delegation. `oracle`, `explore`, `librarian`, `momus`, `metis`, and `multimodal-looker` are read-only consultants — they return findings, they never edit.

Sizing is a two-branch decision made per checkbox, before dispatch:

- **Splittable work splits.** When the checkbox decomposes into independent pieces, dispatch them as a swarm of `sisyphus-junior` workers in ONE parallel burst — many small cheap workers in parallel beat one large delegation.
- **Cohesive hard work stays whole.** When splitting would sever shared reasoning (one algorithm, one migration, one subtle bug), send the WHOLE problem to ONE `sisyphus-junior` worker as a single delegation; take `oracle` first only when the central decision cannot be settled from evidence. Never force-split work whose parts share one insight.

Each sub-task message must include:

1. Goal and exact files or directories in scope.
2. The tests already covering the touched behavior, READ before any edit as the behavior of record (intent, coverage, pass); a bug's reproduction captured before the fix. A new test ONLY where the repository keeps tests for this behavior AND a regression would otherwise pass unnoticed by the sub-task's Manual-QA scenario — never one that mirrors its implementation (mock-call assertions, pinned constants) or restates the change.
3. Implementation constraints from the plan and project rules.
4. Automated verification commands to run.
5. One Manual-QA channel, named with the exact tool and exact invocation (the literal `curl`, `send-keys`, `page.click` / `session.click`, payload, selectors, and the binary observable that decides PASS/FAIL), not "verify it works". A LIGHT checkbox needs one real-surface proof of its deliverable, and auxiliary surfaces (CLI stdout, DB state diff, parsed config dump) are first-class when the surface is CLI- or data-shaped:
   - HTTP call: `curl -i` against the live endpoint.
   - Terminal / TUI: drive a real pty; `tmux send-keys` is fine for a boot/behavior smoke, but color/layout/CJK evidence goes through the xterm.js web terminal below, NEVER `tmux capture-pane`.
   - Browser use: omowright from js eval (staged in the `browser` skill) — the owned engine (`connectPipe` on a task-owned profile, `connectCloakProfile` for bot-scored targets) for unauthenticated pages, the attached engine (`connectBrowserSkill()` in the user's signed-in browser) when the page needs their login; never a clone of or a launch against the live profile.
   - Computer use: OS-level GUI automation against the running desktop app when the surface is not a page.
   - TUI visual evidence: when a TUI claim needs visual QA or PR proof, run `bun script/qa/web-terminal-visual-qa.mjs --command "<cmd>" --input "{Enter}" --evidence-dir <dir>` (real pty rendered through xterm.js in Chrome) and attach `terminal.png` plus `metadata.json`.
6. The adversarial classes that apply to this sub-task (from the 9 ultraqa classes) and how each is probed.
7. Required artifact path and cleanup receipt.
8. Tool-use expectations: batch independent tool calls in parallel; when the harness exposes a code-execution surface (`execute`), use it for multi-call steps instead of one-by-one calls.

The 9 ultraqa classes are trigger-mapped: new input parsing → malformed input; untrusted external text → prompt injection; resumable or long-running flows → cancel/resume; generated or cached artifacts → stale state; uncommitted user files in scope → dirty worktree; long external commands → hung or long commands; new or timing-sensitive tests → flaky tests; log-based success claims → misleading success output; mid-operation interrupts → repeated interruptions. A class applies when its trigger fact holds. Probe each applicable class; record the rest as not-applicable with a one-line reason.

## Phase 4: Verify and record evidence

For each checkbox, complete all five gates before marking it done:

1. Plan reread: confirm the checkbox and acceptance criteria.
2. Automated verification: run tests, typecheck, lint, build, or the plan-specific equivalent with `shell`.
3. Manual-QA channel: capture a real artifact, not a dry-run claim.
4. Adversarial QA: exercise every class the Phase 3 trigger map marks applicable and capture the observable result for each.
5. Cleanup: register every QA resource teardown as its own todo when spawned (QA scripts, tmux assets, browser sessions, PIDs, ports, containers, temp dirs), execute each, and capture the receipt. No QA asset is left running.

Append evidence to `.omo/ulw-execute/ledger.jsonl`, one JSON object per line. Include at least `event`, `plan`, `task`, `session_id`, `commands`, `artifact`, `adversarial_classes`, and `cleanup` fields. `adversarial_classes` lists each probed class with its observable result and each ruled-out class with a one-line reason.

### Gate planner→coder (obligatorio por worker)

Antes del primer todo de IMPLEMENTACIÓN de cada worker — las delegaciones de lectura, exploración e investigación quedan exentas — el worker escribe `.omo/ulw-execute/plan-interpretation.md` de 40 líneas como máximo, con exactamente estos cinco bullets:

1. **Objetivo** — qué entendió que el todo pide, con sus palabras, nombrando el entregable y la superficie donde vive.
2. **Supuestos** — todo hecho que está tomando prestado en vez de leer: interfaces, formas de datos, naming, orden, permisos.
3. **Archivos** — las rutas exactas que va a crear, editar o borrar, y ninguna otra.
4. **Edge cases y condiciones** — los límites de comportamiento, declarados con los cinco patrones EP: **conceptos core** (los sustantivos del problema), **edge cases** (vacío, nulo, duplicado, concurrente, valores de borde), **lógica compleja** (orden, idempotencia, transiciones de estado), **frases relacionales** (relaciones entre entidades y su cardinalidad) y **juicios de condición** (cada `if` con la condición que lo hace verdadero y qué pasa cuando no).
5. **Qué NO hará** — el fuera de alcance explícito, incluidos los arreglos adyacentes que haya detectado.

El orquestador corre el gate con el mismo checklist de cinco EP contra el todo y sus criterios de aceptación, ANTES de que el código se escriba. Cuenta como divergencia cualquier ítem que falle: objetivo distinto, un supuesto que el repositorio contradice, un archivo fuera del alcance declarado, un edge case que los criterios de aceptación nombran y el archivo omite, o un fuera de alcance que se come el entregable. Con divergencia: corregí la interpretación con el worker, pedí el archivo reescrito y recién entonces se habilita el código. Sin divergencia: se procede.

El gate se registra en el ledger como campo aditivo de la entrada de la tarea:

```json
"plan_interpretation": {
  "status": "aligned | diverged-corrected",
  "divergences": ["<EP item>: <qué divergió>"],
  "file_sha256": "<hash del plan-interpretation.md con el que se habilitó el código>"
}
```

Un gate sin registro no ocurrió: sin `plan_interpretation` en la entrada de la tarea no hay primer commit de implementación, y un `diverged-corrected` exige el hash del archivo corregido.

### Completion contract

El done claim de un worker nunca es final. Cada sub-tarea de implementación devuelve un `DoneClaim` que incluye el receipt de aceptación del todo; el orquestador (o el verificador adversarial en un contexto distinto) re-ejecuta ese receipt con `shell`, un contexto diferente corre `AdversarialVerify` sondeando o reproduciendo el claim, las fallas vuelven al ejecutor, y sólo un veredicto confirmado se convierte en `FullyDone`.

```json
{
  "DoneClaim": {
    "task": "<task id/title>",
    "changed_files": ["path"],
    "acceptance": [{ "cmd": "<command the orchestrator runs>", "expect": "<exact expected output or exit status>" }],
    "tests": ["exact command + result"],
    "manual_qa": ["artifact path"],
    "cleanup": ["receipt"],
    "risks": ["known risk or none"]
  },
  "AdversarialVerify": {
    "verdict": "confirmed | false-positive | needs-fix | needs-human-review",
    "evidence": ["file path, command, log, artifact, or explicit not inspected"],
    "acceptance_receipt": [{ "cmd": "...", "expect": "...", "observed": "...", "pass": true }],
    "repro": "exact command or manual steps when available",
    "confidence": 0.0
  }
}
```

Rules:
- `DoneClaim.acceptance` replica verbatim los pares `{cmd, expect}` del todo: una entrada por criterio de aceptación, sin parafrasear ni sustituir el comando por uno vecino más cómodo.
- El orquestador —o el verificador adversarial en un contexto distinto— corre cada `cmd` él mismo con `shell` y compara la salida observada contra `expect`. Sólo esa re-ejecución cierra un criterio: **ningún criterio se cierra por self-report del worker**, por la salida que pegó, ni por su afirmación de haber corrido el comando.
- **Si un criterio no es ejecutable por el orquestador** —interactivo, credencial que no tiene, no determinístico, o inobservable desde su lado— el todo es inválido: se corrigen los criterios de aceptación (volver el criterio observable o reemplazar el comando) y se re-despacha antes de continuar. Nunca se marca done por confianza.
- `confirmed` is the only pass verdict. `false-positive`, `needs-fix`, and `needs-human-review` all block checkbox completion.
- The verifier must be independent from the executor: spawn `oracle` for a hard independent verdict, `momus` for a plan-conformance review, or a fresh reviewer worker, or root only when root did not implement or materially rewrite that task.
- A worker done claim must be independently verified before it becomes checkbox completion.
- On any non-confirmed verdict, append the feedback to the ledger, reset the checkbox work to in-progress, and re-dispatch the executor with the exact failure.
- The verifier must probe the applicable adversarial keys, including `stale_state`, `dirty_worktree`, and `misleading_success_output`, before allowing `FullyDone`.

## Phase 5: Mark progress

Only after verification passes:

1. Edit the plan checkbox from `- [ ]` to `- [x]`.
2. Re-read the plan and confirm the remaining count decreased.
3. Mark the matching `todowrite` item `completed` and append a `task-completed` ledger entry.
4. Continue with the next checkbox. Do not ask whether to continue.

## Completion

When all top-level checkboxes in `## TODOs` and `## Final Verification Wave` are complete:

1. Run the plan's final verification commands with `shell`.
2. For PR/branch work, finish the lifecycle from the last phase's worktree: sync `.omo/` state back to the main repo, create or update the PR, wait for review/verification gates, merge by default unless explicitly opted out, and remove the worktree only after successful merge or explicit handoff.
3. The bridge completes the boulder work and clears the goal on `session.idle`, once the native goal reports complete, every top-level checkbox is `[x]`, and the final wave approved. Do not edit the registry to force it; if the goal does not clear, an open checkbox is the cause to find.
4. Print an `ORCHESTRATION COMPLETE` block with the plan path, verification commands, artifacts, and cleanup receipts.

## Hard rules

- No production change before the tests covering that behavior were read and a bug's reproduction captured; existing tests are green on the unchanged code first, and one that contradicts the intent is a FINDING, never edited green.
- No `--dry-run` as completion evidence.
- No tests-only completion claim. A Manual-QA artifact is required.
- **NO DIRECT IMPLEMENTATION BY THE ORCHESTRATOR.** Root NEVER edits product files, writes tests, or runs QA itself — a spawned `subagent` does.
- No completion claim while an applicable ultraqa adversarial class was never probed. Each applicable class needs a captured observable result; each skipped class needs a one-line not-applicable reason in the ledger.
- No implementation, review, or merge in the main checkout; every phase works in its task-owned worktree.
- Session ids in the boulder registry are `opencode:<session_id>` (bare ids allowed); never invent a prefix, and never write the registry yourself.
- No stale-memory execution. The plan and ledger are the durable source of truth; the native goal carries the objective.
