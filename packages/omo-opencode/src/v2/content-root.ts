import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * [OMC] v2 packaged content resolution (task 36).
 *
 * The plugin ships the canonical project content (`dist/content/skills` and
 * `dist/content/commands`, generated from `.agents/` by `script/build-content.ts`)
 * so an installed plugin works without the consumer having a project `.agents`
 * tree. The relative distance from the consuming bundle to `content/` mirrors
 * `sharedSkillsRootPath()` because both trees are emitted at the dist root:
 *
 *   dist/index.js              -> dist/content       (sibling)
 *   dist/cli/index.js          -> dist/content       (parent)
 *   plugins/omo/dist/index.js  -> plugins/omo/content (parent; marketplace layout)
 *
 * In the dev repo there is no built `content/` next to the sources, so the
 * caller also probes `<projectDirectory>/.agents` — that directory is the single
 * source of truth and always takes precedence over the packaged copy.
 */

export type ContentKind = "skills" | "commands"

export type ContentRootOptions = {
  /** Explicit packaged root (the directory that contains `skills/` and `commands/`). */
  readonly contentRoot?: string
  /** Project directory whose `.agents` tree wins over the packaged copy. */
  readonly projectDirectory?: string
}

/** Probe `<bundleDirectory>/content` then `<bundleDirectory>/../content`. */
export function probeContentRoot(bundleDirectory: string): string | undefined {
  const candidates = [resolve(bundleDirectory, "content"), resolve(bundleDirectory, "..", "content")]
  return candidates.find((candidate) => existsSync(candidate))
}

/** The packaged content root relative to the bundle that inlined this module. */
export function packagedContentRootPath(): string | undefined {
  return probeContentRoot(fileURLToPath(new URL(".", import.meta.url)))
}

function contentKindDirectory(kind: ContentKind): string {
  return kind === "commands" ? "command" : "skills"
}

/**
 * Resolve the content directories to scan for `kind`, in precedence order:
 * the dev project `.agents` tree first, then the packaged `content/` tree.
 * Only existing directories are returned.
 */
export function resolveContentDirs(kind: ContentKind, options: ContentRootOptions = {}): string[] {
  const dirs: string[] = []
  const projectDirectory = options.projectDirectory
  if (projectDirectory !== undefined) {
    const dev = join(projectDirectory, ".agents", contentKindDirectory(kind))
    if (existsSync(dev)) dirs.push(dev)
  }

  const root = options.contentRoot ?? packagedContentRootPath()
  if (root !== undefined) {
    const packaged = join(root, kind)
    if (existsSync(packaged) && !dirs.includes(packaged)) dirs.push(packaged)
  }

  return dirs
}
