# Model capabilities maintenance

Model capability resolution is layered:

1. runtime metadata from connected providers;
2. the bundled `models.dev` snapshot
   (`packages/model-core/src/model-capabilities/bundled-snapshot.ts`);
3. explicit compatibility aliases (`packages/model-core/src/model-capability-aliases.ts`);
4. heuristics as the last resort.

## Policy

- Requirement model ids must be canonical. Decorated names (`-high`, `-low`, `-thinking`) are
  not added where a canonical id plus structured settings express the same thing.
- Aliases exist only for compatibility with historical names or provider-specific
  decorations. Normalise at the edge, then continue with the canonical id internally.

## Adding an alias

1. Add the rule to `packages/model-core/src/model-capability-aliases.ts`.
2. Record why the alias exists.
3. Add or update a test that covers it.
4. Confirm the alias target exists in the bundled snapshot.

## Guardrails

The model-core test suite enforces the invariants:

```bash
bun test packages/model-core
```

- exact alias targets must exist in the bundled snapshot;
- exact alias keys must not silently become canonical `models.dev` ids;
- pattern aliases must not rewrite canonical snapshot ids;
- requirement models must stay canonical and snapshot-backed.

There is no automated snapshot-refresh workflow: the bundled snapshot
(`packages/model-core/fixtures/model-capabilities.generated.json`) is updated alongside the
source change that needs it, and the guardrail suite above is the gate.
