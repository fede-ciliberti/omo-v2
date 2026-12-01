# Provenance and license compliance

This repository is a fork of [oh-my-openagent](https://github.com/code-yeongyu/oh-my-openagent)
(OMC), rebuilt as an **OpenCode v2 only, native-first plugin**. It is maintained as
internal-use tooling and published so the build is reproducible.

## 1. Upstream provenance

| Field | Value |
| --- | --- |
| Upstream repository | `https://github.com/code-yeongyu/oh-my-openagent` |
| Base commit | `d1317056ebdea8d22664f87046628f105a8be58f` (tag `v5.1.4`) |
| Upstream license | Sustainable Use License 1.0 (SUL-1.0) |
| Fork remote (`origin`) | `https://github.com/fede-ciliberti/omo-v2` |
| Source fork (`fazulfi`) | `https://github.com/fazulfi/omo-v2` — wrote the original V2 port; read-only here |
| Legacy fork (`omo-v1`) | `https://github.com/fede-ciliberti/oh-my-openagent` — holds the V1 line |
| Upstream remote (`upstream`) | fetch-only; never pushed to |

### Files that must not be altered

| File | sha256 (at the base commit) |
| --- | --- |
| `LICENSE.md` | `b61ac928f152d13517328263e6bee9175b928f9ab696a2d2ca2b6cfd961ddc32` |
| `THIRD-PARTY-NOTICES.md` | `5cba3d05e48cb53d89acaf701ff727bc09a571b0b35f2ce71c9737a79901ab1b` |

`LICENSE.md` and `THIRD-PARTY-NOTICES.md`, and every embedded copyright or attribution
notice, must stay intact in every commit. Verify with `sha256sum LICENSE.md
THIRD-PARTY-NOTICES.md`.

## 2. SUL-1.0 compliance

The license has no revenue threshold. The gate is the **mode of use**:

- internal business use and non-commercial use are permitted;
- distribution is permitted only free of charge for non-commercial purposes;
- notices must stay intact.

This fork is internal tooling for the owner's own development work. It is not resold and not
embedded in a product the owner sells. The source is published free of charge with the
notices intact, which satisfies the distribution clause.

- **Verdict: PASS.**
- **Still prohibited**: pushing to `upstream`, and removing or altering the license or
  attribution notices.

The npm packages (`oh-my-opencode`, `oh-my-openagent`) are published from this repository by
the release workflow described in [release-process.md](reference/release-process.md). They
carry the same license and the same notices.

## 3. Toolchain pin

The plugin targets the official OpenCode v2 packages. `package.json` pins them exactly (no
`^` or `~`):

| Package | Pinned version |
| --- | --- |
| `@opencode/plugin` | `2.1.3` |
| `@opencode/client` | `2.1.3` |

CI installs with `--frozen-lockfile`, so `package.json` is only edited in the same change as
the lockfile regeneration. The host CLI is not a dependency: the plugin loads into whatever
v2 host the developer has installed.

Rules that keep the tree honest:

- **No `@opencode-ai/*` imports.** Those are the V1-line packages. A static gate enforces zero
  imports across the kept packages; see
  [`script/shared-core-extraction-guard.test.ts`](../script/shared-core-extraction-guard.test.ts).
- **The plugin API is the only host coupling.** `@opencode/plugin` is imported by the adapter
  package `packages/omo-opencode`; the pure packages (`utils`, `model-core`, `boulder-state`,
  `lsp-core`, `mcp-stdio-core`) stay harness-neutral.
- **No third-party package named `opencode2`.** The official CLI's own `opencode2` bin alias
  is unrelated and fine.

## 4. What changed from upstream

The V1 architecture is gone: no multi-harness adapters, no task or team engine, no CLI or
installer, no platform binaries. What remains is the plugin surface described in
[features](./reference/features.md) and the pure packages it needs. The git history holds the
removed implementation; nothing in the current tree claims otherwise.

## 5. Verification

```bash
sha256sum LICENSE.md THIRD-PARTY-NOTICES.md   # must match section 1
grep -rn '@opencode-ai/' packages/*/src | wc -l   # must be 0
```

Run both before a release. A mismatch is a compliance defect, not a documentation issue.
