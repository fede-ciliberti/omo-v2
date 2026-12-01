import { existsSync, readdirSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import type { Plugin } from "@opencode/plugin"
import { sharedSkillsRootPath } from "@oh-my-opencode/shared-skills"

import { resolveContentDirs } from "./content-root"

/**
 * [OMC] v2 skills-location fallback (task 14b).
 *
 * V2 (2.1.3) scans skills from `~/.agents/skills`, `~/.claude/skills` and the
 * project `.agents/skills` — but NOT `~/.config/opencode/skills`, the location
 * of the 11 OCS production skills (`enowx-rag`, `frontend-ui-ux`,
 * `impeccable`, `impeccable-style`, `ocs-*`…). Without a fallback those 11
 * skills silently disappear on the V2 cutover.
 *
 * This module re-exposes them to V2 WITHOUT moving or deleting the production
 * files: it reads each `SKILL.md` from `~/.config/opencode/skills`, parses the
 * frontmatter (`name`, `description`), and injects a `Skill.Info` via
 * `ctx.skill.transform(editor => editor.add(info))` — the V2 equivalent of the
 * V1 skill registry (same transform mechanism the task-10 tool port uses).
 *
 * The production `~/.config/opencode/skills` tree is only ever READ, never
 * written, renamed, or deleted.
 *
 * [OMC] v2 shared-skill registration (task 35).
 *
 * The plugin also ships the cross-harness bundle in `@oh-my-opencode/shared-skills`
 * (`packages/shared-skills/skills` in dev, `dist/skills` once packaged). V2 does
 * not scan that tree either, so every `SKILL.md` under `sharedSkillsRootPath()`
 * is registered through the same transform.
 *
 * [OMC] v2 packaged project-content registration (task 36).
 *
 * The canonical project skills live in `.agents/skills` and are copied to
 * `dist/content/skills` at build time (`script/build-content.ts`), so an
 * installed plugin exposes them without the consumer having a project `.agents`
 * tree.
 *
 * Scan order is the documented precedence, highest first: native catalog
 * (`editor.list()`) → `~/.config/opencode/skills` → project `.agents/skills` →
 * packaged `content/skills` → the shared bundle. The id dedupe inside the
 * transform callback makes the first copy win, so a project, packaged or user
 * skill is never clobbered by the shared copy of the same id.
 */

// ---------------------------------------------------------------------------
// Types derived from the V2 plugin Context (no @opencode/schema runtime import)
// ---------------------------------------------------------------------------

type PluginContext = Parameters<Parameters<typeof Plugin.define>[0]["setup"]>[0]
type SkillEditor = Parameters<Parameters<PluginContext["skill"]["transform"]>[0]>[0]

/** V2 `Skill.Info` — the accepted shape of `editor.add(skill)`. */
export type SkillInfo = Parameters<SkillEditor["add"]>[0]

// ---------------------------------------------------------------------------
// Frontmatter parsing (YAML subset: `name`, `description`)
// ---------------------------------------------------------------------------

export type SkillFrontmatter = {
  readonly name?: string
  readonly description?: string
  readonly use_when?: string
}

function unquoteScalar(value: string): string {
  if (value.length >= 2 && value[0] === '"' && value[value.length - 1] === '"') {
    return value.slice(1, -1)
  }
  if (value.length >= 2 && value[0] === "'" && value[value.length - 1] === "'") {
    return value.slice(1, -1)
  }
  return value
}

type ScalarField = {
  readonly value: string
  /** Index of the last line consumed (block scalars span multiple lines). */
  readonly consumedThrough: number
}

/**
 * Parse a scalar frontmatter field starting at `startIndex`, supporting plain,
 * quoted, and block (`>`, `>-`, `|`, `|-`) values.
 */
function parseScalarField(lines: readonly string[], startIndex: number, key: string): ScalarField {
  const line = lines[startIndex]
  const rest = line.slice(key.length + 1).trim()
  if (rest === ">-" || rest === ">" || rest === "|-" || rest === "|") {
    const block: string[] = []
    let j = startIndex + 1
    while (j < lines.length && (lines[j].startsWith("  ") || lines[j] === "")) {
      if (lines[j] !== "") block.push(lines[j].trim())
      j += 1
    }
    return { value: block.join(rest.startsWith("|") ? "\n" : " "), consumedThrough: j - 1 }
  }
  return { value: unquoteScalar(rest), consumedThrough: startIndex }
}

/**
 * Parse the leading `---` frontmatter block of a SKILL.md. Handles:
 *   - `name: value` (plain scalar)
 *   - `description: value` (plain or quoted scalar)
 *   - `description: >-` / `>` / `|-` / `|` (block scalar, indented continuation)
 *   - `use_when: value` (same scalar forms) — a mandatory activation condition
 */
export function parseSkillFrontmatter(content: string): SkillFrontmatter {
  const lines = content.split(/\r?\n/)
  if (lines[0] !== "---") return {}

  const endIndex = lines.indexOf("---", 1)
  if (endIndex === -1) return {}

  const fmLines = lines.slice(1, endIndex)
  let name: string | undefined
  let description: string | undefined
  let useWhen: string | undefined

  for (let i = 0; i < fmLines.length; i += 1) {
    const line = fmLines[i]
    if (line.startsWith("name:")) {
      const parsed = parseScalarField(fmLines, i, "name")
      name = parsed.value
      i = parsed.consumedThrough
    } else if (line.startsWith("description:")) {
      const parsed = parseScalarField(fmLines, i, "description")
      description = parsed.value
      i = parsed.consumedThrough
    } else if (line.startsWith("use_when:")) {
      const parsed = parseScalarField(fmLines, i, "use_when")
      useWhen = parsed.value
      i = parsed.consumedThrough
    }
  }

  return {
    ...(name !== undefined ? { name } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(useWhen !== undefined ? { use_when: useWhen } : {}),
  }
}

/**
 * Render the catalog description a model sees for a skill. A `use_when`
 * condition is promoted to the front because the description is the only
 * signal the model gets before deciding whether to load the skill.
 */
export function renderSkillDescription(description?: string, useWhen?: string): string | undefined {
  const base = description?.trim()
  const condition = useWhen?.trim()
  if (condition === undefined || condition === "") return base === undefined || base === "" ? undefined : base
  if (base === undefined || base === "") return `MANDATORY — call this skill when: ${condition}`
  return `MANDATORY — call this skill when: ${condition} ${base}`
}

// ---------------------------------------------------------------------------
// Skill directory scanning
// ---------------------------------------------------------------------------

/**
 * Build a V2 `Skill.Info` from a raw record. The V2 `Skill.Info` uses branded
 * string fields (`Skill.ID`, `Skill.Name`, `AbsolutePath`); the brands are
 * compile-time-only (no runtime effect), so the field-level `as` assertions are
 * safe downcasts of plain strings.
 */
function toSkillInfo(raw: {
  readonly id: string
  readonly name: string
  readonly description?: string
  readonly path: string
  readonly content: string
}): SkillInfo {
  return {
    id: raw.id as SkillInfo["id"],
    name: raw.name as SkillInfo["name"],
    path: raw.path as SkillInfo["path"],
    content: raw.content,
    ...(raw.description !== undefined ? { description: raw.description } : {}),
  }
}

export type ScannedSkill = {
  readonly id: string
  readonly name: string
  readonly description?: string
  readonly path: string
}

/**
 * Scan a skills directory (one sub-directory per skill, each with a SKILL.md).
 * Returns `Skill.Info` records ready for `editor.add`.
 */
export function scanSkillDirectory(dir: string): { readonly infos: SkillInfo[]; readonly scanned: ScannedSkill[] } {
  const infos: SkillInfo[] = []
  const scanned: ScannedSkill[] = []

  if (!existsSync(dir)) return { infos, scanned }

  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return { infos, scanned }
  }

  for (const entry of entries) {
    const skillDir = join(dir, entry)
    const skillFile = join(skillDir, "SKILL.md")
    if (!existsSync(skillFile)) continue

    let content: string
    try {
      content = readFileSync(skillFile, "utf8")
    } catch {
      continue
    }

    const { name, description, use_when } = parseSkillFrontmatter(content)
    const id = name ?? entry
    const effectiveName = name ?? entry
    const renderedDescription = renderSkillDescription(description, use_when)

    infos.push(toSkillInfo({ id, name: effectiveName, description: renderedDescription, path: skillDir, content }))
    scanned.push({
      id,
      name: effectiveName,
      ...(renderedDescription !== undefined ? { description: renderedDescription } : {}),
      path: skillDir,
    })
  }

  return { infos, scanned }
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export type RegisterSkillsOptions = {
  /**
   * Directories to scan for skills, highest precedence first. Defaults to the
   * OCS production location `~/.config/opencode/skills`; the project, packaged
   * and shared trees are appended automatically. When provided, this list
   * REPLACES the defaults — the shared bundle is appended only for the
   * default list.
   */
  readonly skillDirs?: readonly string[]
  readonly homeDir?: string
  /**
   * Packaged content root (contains `skills/`). Defaults to the bundle-relative
   * `dist/content`, so an installed plugin finds its own copy.
   */
  readonly contentRoot?: string
  /**
   * Project directory whose `.agents/skills` overrides the packaged copy.
   * Defaults to the plugin location directory.
   */
  readonly projectDirectory?: string
}

/**
 * Directories scanned first when `options.skillDirs` is not given: the user
 * tree `~/.config/opencode/skills`. The project `.agents/skills` tree, the
 * packaged `content/skills` copy and the shared bundle follow it, in that
 * order, so a project or user skill wins over the shared copy of the same id.
 */
export function defaultSkillDirs(homeDir: string = homedir()): string[] {
  return [join(homeDir, ".config", "opencode", "skills")]
}

/**
 * Project content skill directories in precedence order: the dev project
 * `.agents/skills` tree first, then the packaged `dist/content/skills`.
 */
function contentSkillDirs(options: RegisterSkillsOptions, ctx: PluginContext): string[] {
  const projectDirectory = options.projectDirectory ?? ctx.location?.directory
  return resolveContentDirs("skills", {
    ...(options.contentRoot !== undefined ? { contentRoot: options.contentRoot } : {}),
    ...(projectDirectory !== undefined ? { projectDirectory } : {}),
  })
}

export async function registerSkills(
  ctx: PluginContext,
  options: RegisterSkillsOptions = {},
): Promise<() => Promise<void>> {
  const home = options.homeDir ?? homedir()
  const explicitDirs = options.skillDirs

  // Documented precedence, highest first: user tree → project `.agents` →
  // packaged `content/` → shared bundle.
  const dirs = [...(explicitDirs ?? defaultSkillDirs(home)), ...contentSkillDirs(options, ctx)]
  if (explicitDirs === undefined) dirs.push(sharedSkillsRootPath())

  // Scan each directory once, in precedence order. Later directories never
  // shadow an earlier one: the first copy of an id wins.
  const infos = dirs.flatMap((dir) => scanSkillDirectory(dir).infos)
  if (infos.length === 0) return async () => {}

  // The transform callback runs once per catalog build (the host rebuilds the
  // catalog per location/workspace), NOT at registration time, so every
  // decision has to be taken inside the callback against that build's
  // `editor.list()`. A set carried across builds would let the first build
  // consume the ids and every later build silently drop them.
  const registration = await ctx.skill.transform((editor) => {
    const existing = new Set(editor.list().map((skill) => skill.id))
    for (const info of infos) {
      if (existing.has(info.id)) continue
      editor.add(info)
      existing.add(info.id)
    }
  })

  return async () => {
    await registration.dispose()
  }
}
