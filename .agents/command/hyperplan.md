---
description: "(builtin) Adversarial multi-agent planning via native subagent fan-out (5 hostile personas cross-critique, lead synthesizes)"
---

<command-instruction>
You are running the `/hyperplan` command — adversarial multi-agent planning via native subagent fan-out.

LOAD THE HYPERPLAN SKILL IMMEDIATELY:

```
skill(name="hyperplan")
```

After loading the skill, follow its 7-phase workflow EXACTLY using this user request.

Roster contract: five independent `subagent({ agent: "sisyphus-junior", ... })` calls in ONE assistant block, one per persona (`skeptic`, `validator`, `researcher`, `architect`, `creative`). Every child carries its persona prompt from the skill verbatim. Keep each returned `sessionID`: rounds 2 and 3 resume those same children instead of spawning new ones.

<user-request>
$ARGUMENTS
</user-request>

If `subagent` is unavailable, stop and report that the harness exposes no native delegation; never simulate the debate inside one agent.
</command-instruction>
