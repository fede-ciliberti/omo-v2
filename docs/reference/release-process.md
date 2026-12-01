# Release process

Releases are published by GitHub Actions. Nothing is published by hand.

## The gates

| Workflow | Job | What it proves |
| --- | --- | --- |
| `ci.yml` | `ci-mode` | Classifies the change so the expensive jobs only run when they matter |
| `ci.yml` | `block-master-pr` | Pull requests target `dev`; `master` is merge-only |
| `ci.yml` | `test` | `bun test` |
| `ci.yml` | `typecheck` | `bun run typecheck` (`tsgo` across root, script and every workspace package) |
| `ci.yml` | `build` | `bun run build` produces the plugin bundle and the staged content |
| `ci.yml` | `draft-release` | Keeps the next release draft current on `dev` |

A red required check is a merge blocker. It is fixed, never bypassed: no `--admin`, no
skipped test, no retry loop, no platform exclusion.

## What a release publishes

| Artifact | Detail |
| --- | --- |
| npm `oh-my-opencode` | The plugin package (`exports["."].import` → `dist/index.js`) |
| npm `oh-my-openagent` | The same package under its second published name |
| GitHub release | Tagged, with the release notes generated from the changelog |

There are no platform launcher packages, no compiled binaries, no secondary package channels
and no marketplace sync. The plugin is one npm package (published under two names) that the
host imports.

## Publishing

`publish.yml` is dispatched manually with a bump selector (`patch`, `minor`, `major`) or an
explicit semantic version. Its jobs:

1. `gate-reuse` — reuse the CI result for the exact commit instead of re-running it.
2. `preflight-trust` — verify the workspace packages are trusted before any publish token is
   used.
3. `release-metadata` — resolve the version and the tag.
4. `prepare-release-state` — stamp the release state, idempotently. An existing
   `release: v<version>` commit or `v<version>` tag is reused rather than recreated.
5. `dispatch-provenance-safe-publish` — tag the prepared source and dispatch the publishing
   run. It fails closed when a tag already points at a different SHA.
6. `publish-main` — publish `oh-my-opencode` and `oh-my-openagent` to npm with provenance,
   each gated by an "already published" probe so a rerun is safe.
7. `verify-release-notes` — confirm the notes match the changelog.
8. `release` — create the GitHub release.

The workflow uses two dispatches: the first prepares and tags, the second publishes from the
exact prepared SHA.

## Resuming a failed publish

```bash
gh run rerun --failed <run-id>
```

A rerun keeps the original revision, dispatch SHA and inputs. Use a fresh dispatch instead
when the correction has to change any of those (a workflow fix, a wrong version, different
inputs) and no durable release identity exists yet. Once a `release: v<version>` commit, a
`v<version>` tag or an npm publication exists, resume the existing attempt: the idempotency
guards above are what make that safe.

Keep the run id each dispatch returns; do not infer ownership from the newest run.

## Integration policy

- Work lands on `dev`. Pull requests target `dev`; `master` is merge-only and receives
  releases.
- **Merge commits only.** Squash and rebase merges are disabled for this repository; a
  merge commit preserves the branch history the release notes are generated from.
- Documentation that has no runtime effect may land directly on the trunk. Code, tests,
  scripts and agent-facing rules go through a pull request.

## Versioning

Semantic versioning. The version in `package.json` is set by the publish workflow, never by
hand. A prerelease version publishes under its own dist-tag so it never takes over `latest`.

## Post-fix verification

Race-condition and concurrency fixes need one more step than a green CI: the fix must be
re-run against the reporter's reproducer before the issue closes.

- [ ] The reporter (or a maintainer, if the reporter is unavailable) re-runs the documented
      reproducer against the fix commit.
- [ ] The result is recorded in the issue thread as `Repro retested: PASS/FAIL on <SHA>`.
- [ ] If the repro is environmental (a specific OS, provider or model), it is attempted in
      the matching environment.
- [ ] If the repro cannot be obtained, that is said in the issue close **and** in the
      release notes as `Fix unverified end-to-end`.

A timing fix that passes CI but was never retested has historically regressed. CI green is
necessary, not sufficient.
