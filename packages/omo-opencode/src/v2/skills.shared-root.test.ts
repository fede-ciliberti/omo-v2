import { afterEach, describe, expect, it } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { sharedSkillsRootPath } from "@oh-my-opencode/shared-skills"
import { defaultSkillDirs, registerSkills, scanSkillDirectory } from "./skills"

type PluginContext = Parameters<typeof registerSkills>[0]

type AddedSkill = { readonly id: string; readonly name: string; readonly path: string }

type SkillEditorLike = {
  readonly list: () => readonly { readonly id: string }[]
  readonly add: (info: AddedSkill) => void
}

function createSkillContext(seedIds: readonly string[] = []) {
  const added: AddedSkill[] = []
  const current: Array<{ id: string }> = seedIds.map((id) => ({ id }))
  const disposals: string[] = []

  const ctx = {
    skill: {
      transform: async (callback: (editor: SkillEditorLike) => void) => {
        callback({
          list: () => current,
          add: (info) => {
            added.push({ id: String(info.id), name: String(info.name), path: String(info.path) })
            current.push({ id: String(info.id) })
          },
        })
        return {
          dispose: async () => {
            disposals.push("skill-transform")
          },
        }
      },
    },
  }

  return { ctx: ctx as unknown as PluginContext, added, disposals }
}

/**
 * Models the real host: `ctx.skill.transform` defers the callback, and the host
 * invokes it once per catalog build (a fresh catalog per location/workspace),
 * not once at registration time.
 */
function createRebuildingSkillContext(seedIds: readonly string[]) {
  const callbacks: Array<(editor: SkillEditorLike) => void> = []

  const ctx = {
    skill: {
      transform: async (callback: (editor: SkillEditorLike) => void) => {
        callbacks.push(callback)
        return { dispose: async () => {} }
      },
    },
  }

  const build = () => {
    const current: Array<{ id: string }> = seedIds.map((id) => ({ id }))
    for (const callback of callbacks) {
      callback({
        list: () => current,
        add: (info) => {
          current.push({ id: String(info.id) })
        },
      })
    }
    return current.map((entry) => entry.id)
  }

  return { ctx: ctx as unknown as PluginContext, build }
}

const tempDirs: string[] = []

function makeTempHome(): string {
  const dir = mkdtempSync(join(tmpdir(), "omo-skills-"))
  tempDirs.push(dir)
  return dir
}

function writeUserSkill(home: string, id: string, description: string): string {
  const skillDir = join(home, ".config", "opencode", "skills", id)
  mkdirSync(skillDir, { recursive: true })
  writeFileSync(
    join(skillDir, "SKILL.md"),
    ["---", `name: ${id}`, `description: ${description}`, "---", "", `# ${id}`].join("\n"),
  )
  return skillDir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("shared skills root", () => {
  it("resolves to an existing skills directory", () => {
    // given the packaged shared-skills bundle on disk
    const root = sharedSkillsRootPath()

    // then the probe returns a real directory
    expect(existsSync(root)).toBe(true)
  })

  it("scans the packaged bundle and yields ulw-plan, ulw-execute and ast-grep", () => {
    // when the shared root is scanned
    const { scanned } = scanSkillDirectory(sharedSkillsRootPath())
    const ids = new Set(scanned.map((skill) => skill.id))

    // then the flagship bundled skills are present exactly once each
    expect(ids.has("ulw-plan")).toBe(true)
    expect(ids.has("ulw-execute")).toBe(true)
    expect(ids.has("ast-grep")).toBe(true)
    expect(scanned.filter((skill) => skill.id === "ulw-plan")).toHaveLength(1)
  })

  it("defaults to the user tree, which is scanned ahead of every other source", () => {
    // when the default directories are derived for a home
    const dirs = defaultSkillDirs(join("/home", "tester"))

    // then the user tree is the only default and it comes first
    expect(dirs).toHaveLength(1)
    expect(resolve(dirs[0])).toBe(resolve(join("/home", "tester", ".config", "opencode", "skills")))
  })

  it("scans user, project, packaged content and the shared bundle in that order", async () => {
    // given a project tree that overrides a shared skill id
    const home = makeTempHome()
    const project = makeTempHome()
    const projectSkillDir = join(project, ".agents", "skills", "ulw-plan")
    mkdirSync(projectSkillDir, { recursive: true })
    writeFileSync(
      join(projectSkillDir, "SKILL.md"),
      ["---", "name: ulw-plan", "description: Project copy.", "---", "", "# ulw-plan"].join("\n"),
    )
    const { ctx, added } = createSkillContext()

    // when the defaults are registered for that home and project
    await registerSkills(ctx, { homeDir: home, projectDirectory: project })

    // then the project copy is the only ulw-plan registered ...
    const planEntries = added.filter((skill) => skill.id === "ulw-plan")
    expect(planEntries).toHaveLength(1)
    expect(resolve(planEntries[0].path)).toBe(resolve(projectSkillDir))
    // ... it is added before the shared bundle ...
    expect(added.findIndex((skill) => skill.id === "ulw-plan")).toBeLessThan(
      added.findIndex((skill) => skill.id === "ast-grep"),
    )
    // ... and the shared skills that do not collide still land after it
    expect(added.some((skill) => skill.id === "ast-grep")).toBe(true)
  })

  it("does not re-add a skill already present in the native catalog", async () => {
    // given a catalog that already exposes the shared ulw-plan
    const { ctx, added } = createSkillContext(["ulw-plan"])

    // when the packaged bundle is registered
    await registerSkills(ctx, { skillDirs: [sharedSkillsRootPath()] })
    const ids = added.map((skill) => skill.id)

    // then the existing catalog skill wins and the other shared skills still land
    expect(ids).not.toContain("ulw-plan")
    expect(ids).toContain("ulw-execute")
    expect(ids).toContain("ast-grep")
  })

  it("registers the user copy of a shared id instead of the packaged one", async () => {
    // given a user tree that overrides a packaged skill id
    const home = makeTempHome()
    const userSkillDir = writeUserSkill(home, "ulw-plan", "Local override.")
    const { ctx, added } = createSkillContext()

    // when the defaults are registered for that home
    await registerSkills(ctx, { homeDir: home })

    // then exactly one ulw-plan is added and it is the user copy
    const planEntries = added.filter((skill) => skill.id === "ulw-plan")
    expect(planEntries).toHaveLength(1)
    expect(resolve(planEntries[0].path)).toBe(resolve(userSkillDir))
    // and the packaged skills that do not collide are still registered
    expect(added.some((skill) => skill.id === "ast-grep")).toBe(true)
  })

  it("replaces the defaults entirely when skillDirs is given", async () => {
    // given an explicit directory list
    const emptyDir = makeTempHome()
    const { ctx, added } = createSkillContext()

    // when registerSkills runs with that list
    await registerSkills(ctx, { skillDirs: [emptyDir] })

    // then no packaged shared skill is registered
    expect(added).toHaveLength(0)
  })

  it("disposes the skill transform when the cleanup runs", async () => {
    // given a registered user tree
    const home = makeTempHome()
    writeUserSkill(home, "demo", "Demo skill.")
    const { ctx, disposals } = createSkillContext()

    // when the register handle is released
    const cleanup = await registerSkills(ctx, { skillDirs: [join(home, ".config", "opencode", "skills")] })
    expect(disposals).toHaveLength(0)
    await cleanup()

    // then the transform registration is disposed
    expect(disposals).toEqual(["skill-transform"])
  })

  it("registers into every catalog build, not only the first one", async () => {
    // given a host that rebuilds the catalog per location/workspace
    const { ctx, build } = createRebuildingSkillContext(["opencode", "report"])

    // when the packaged bundle is registered once
    await registerSkills(ctx, { skillDirs: [sharedSkillsRootPath()] })

    // then both builds carry the packaged skills
    const first = build()
    const second = build()
    expect(first).toContain("ulw-plan")
    expect(second).toContain("ulw-plan")
    expect(second).toEqual(first)
  })

  it("keeps the native catalog ahead of the packaged copy on every build", async () => {
    // given a native build that already exposes ulw-plan
    const { ctx, build } = createRebuildingSkillContext(["opencode", "report", "ulw-plan"])

    // when the packaged bundle is registered
    await registerSkills(ctx, { skillDirs: [sharedSkillsRootPath()] })

    // then the native ulw-plan is counted once and the rest still lands
    const ids = build()
    expect(ids.filter((id) => id === "ulw-plan")).toHaveLength(1)
    expect(ids).toContain("ulw-execute")
  })
})
