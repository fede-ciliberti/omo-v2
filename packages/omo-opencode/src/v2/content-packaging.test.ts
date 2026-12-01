import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { extractCommandInstruction, parseCommandFrontmatter, readContentCommands, registerCommands } from "./commands"
import { probeContentRoot, resolveContentDirs } from "./content-root"
import { registerSkills } from "./skills"

const KEPT_COMMAND_NAMES = [
  "get-unpublished-changes",
  "handoff",
  "hyperplan",
  "omomomo",
  "publish",
  "refactor",
  "remove-ai-slops",
  "remove-deadcode",
  "security-research",
] as const

const BRIDGE_COMMAND_NAMES = ["start-work", "stop-continuation", "ulw-execute"] as const

const tempDirs: string[] = []

function makeTempDirectory(prefix: string): string {
  const directory = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(directory)
  return directory
}

/** A fake packaged content root: `<root>/skills/<id>/SKILL.md` + `<root>/commands/<name>.md`. */
function makeContentRoot(skillIds: readonly string[], commandNames: readonly string[]): string {
  const root = makeTempDirectory("omo-content-")
  for (const id of skillIds) {
    const dir = join(root, "skills", id)
    mkdirSync(dir, { recursive: true })
    writeFileSync(
      join(dir, "SKILL.md"),
      ["---", `name: ${id}`, `description: Packaged ${id}.`, "---", "", `# ${id}`].join("\n"),
    )
  }
  mkdirSync(join(root, "commands"), { recursive: true })
  for (const name of commandNames) {
    writeFileSync(
      join(root, "commands", `${name}.md`),
      [
        "---",
        `description: Packaged ${name}.`,
        "argument-hint: <target>",
        "---",
        "",
        "<command-instruction>",
        `Run the packaged ${name} for $ARGUMENTS`,
        "</command-instruction>",
      ].join("\n"),
    )
  }
  return root
}

afterEach(() => {
  for (const directory of tempDirs.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type SkillEditorLike = {
  readonly list: () => readonly { readonly id: string }[]
  readonly add: (info: { readonly id: string; readonly name: string; readonly path: string }) => void
}

function createSkillContext(seedIds: readonly string[] = []) {
  const added: Array<{ readonly id: string; readonly path: string }> = []
  const current: Array<{ id: string }> = seedIds.map((id) => ({ id }))

  const ctx = {
    skill: {
      transform: async (callback: (editor: SkillEditorLike) => void) => {
        callback({
          list: () => current,
          add: (info) => {
            added.push({ id: String(info.id), path: String(info.path) })
            current.push({ id: String(info.id) })
          },
        })
        return { dispose: async () => {} }
      },
    },
  }

  return { ctx, added }
}

type CommandLike = { readonly name: string; readonly execute: (input: never) => Promise<void> }

function createCommandContext(directory: string, projectCommandNames: readonly string[] = []) {
  const commands = new Map<string, CommandLike>()
  const prompts: Array<{ readonly sessionID: string; readonly text: string }> = []

  const ctx = {
    location: { directory },
    command: {
      list: async () => ({
        location: { directory },
        data: projectCommandNames.map((name) => ({ name })),
      }),
      transform: async (callback: (editor: { add: (definition: CommandLike) => void }) => void) => {
        callback({ add: (definition) => commands.set(definition.name, definition) })
        return { dispose: async () => {} }
      },
    },
    session: {
      prompt: async (input: { readonly sessionID: string; readonly text: string }) => {
        prompts.push({ sessionID: input.sessionID, text: input.text })
      },
    },
    event: {
      subscribe: (options?: { readonly signal?: AbortSignal }) => {
        const signal = options?.signal
        return {
          [Symbol.asyncIterator]() {
            return {
              next(): Promise<IteratorResult<{ readonly type: string }>> {
                if (signal?.aborted) return Promise.resolve({ done: true, value: undefined })
                return new Promise((resolve) => {
                  signal?.addEventListener("abort", () => resolve({ done: true, value: undefined }), {
                    once: true,
                  })
                })
              },
            }
          },
        }
      },
    },
  }

  return { ctx, commands, prompts }
}

describe("content root resolution", () => {
  test("#given a bundle directory with a sibling content tree #when probed #then the content root is found", () => {
    // given a bundle dir whose sibling `content/` exists
    const bundleDirectory = makeTempDirectory("omo-bundle-")
    mkdirSync(join(bundleDirectory, "content", "skills"), { recursive: true })

    // when the packaged root is probed
    const root = probeContentRoot(bundleDirectory)

    // then the sibling content directory resolves
    expect(resolve(root ?? "")).toBe(resolve(bundleDirectory, "content"))
  })

  test("#given a packaged root and a project .agents tree #when resolved #then the project tree comes first", () => {
    // given both trees
    const projectDirectory = makeTempDirectory("omo-project-")
    mkdirSync(join(projectDirectory, ".agents", "command"), { recursive: true })
    const contentRoot = makeContentRoot([], ["refactor"])

    // when the command dirs are resolved
    const dirs = resolveContentDirs("commands", { projectDirectory, contentRoot })

    // then the dev project tree wins and the packaged copy is still scanned
    expect(dirs).toHaveLength(2)
    expect(resolve(dirs[0] ?? "")).toBe(resolve(projectDirectory, ".agents", "command"))
    expect(resolve(dirs[1] ?? "")).toBe(resolve(contentRoot, "commands"))
  })
})

describe("packaged skills", () => {
  test("#given a packaged content root #when skills register #then each packaged skill is added", async () => {
    // given
    const contentRoot = makeContentRoot(["alpha-skill", "beta-skill"], [])
    const { ctx, added } = createSkillContext()

    // when
    await registerSkills(ctx as never, { skillDirs: [], contentRoot })

    // then
    expect(added.map((skill) => skill.id).sort()).toEqual(["alpha-skill", "beta-skill"])
  })

  test("#given a project skill of the same id #when the packaged copy registers #then the project one wins", async () => {
    // given a catalog that already exposes alpha-skill
    const contentRoot = makeContentRoot(["alpha-skill", "beta-skill"], [])
    const { ctx, added } = createSkillContext(["alpha-skill"])

    // when
    await registerSkills(ctx as never, { skillDirs: [], contentRoot })

    // then alpha-skill is not duplicated and beta-skill still lands
    expect(added.map((skill) => skill.id)).toEqual(["beta-skill"])
  })
})

describe("packaged commands", () => {
  test("#given a packaged content root #when commands register #then the nine kept commands plus the three bridge commands exist", async () => {
    // given
    const directory = makeTempDirectory("omo-commands-content-")
    const contentRoot = makeContentRoot([], KEPT_COMMAND_NAMES)
    const { ctx, commands } = createCommandContext(directory)

    // when
    const cleanup = await registerCommands(ctx as never, { contentRoot })

    // then
    expect([...commands.keys()].sort()).toEqual([...KEPT_COMMAND_NAMES, ...BRIDGE_COMMAND_NAMES].sort())
    await cleanup()
  })

  test("#given a project command of the same name #when content commands register #then the project command is not overridden", async () => {
    // given a project already defines refactor
    const directory = makeTempDirectory("omo-commands-")
    const contentRoot = makeContentRoot([], KEPT_COMMAND_NAMES)
    const { ctx, commands } = createCommandContext(directory, ["refactor"])

    // when
    const cleanup = await registerCommands(ctx as never, { contentRoot })

    // then the other eight content commands and the bridge commands register, refactor does not
    const registered = commands.get("refactor")
    expect(registered).toBeUndefined()
    expect(commands.has("handoff")).toBe(true)
    expect(commands.has("security-research")).toBe(true)
    expect([...commands.keys()]).toHaveLength(KEPT_COMMAND_NAMES.length - 1 + BRIDGE_COMMAND_NAMES.length)
    await cleanup()
  })

  test("#given a content command #when it executes #then $ARGUMENTS is replaced and the prompt is sent once", async () => {
    // given
    const directory = makeTempDirectory("omo-commands-run-")
    const contentRoot = makeContentRoot([], ["refactor"])
    const { ctx, commands, prompts } = createCommandContext(directory)
    const cleanup = await registerCommands(ctx as never, { contentRoot })

    // when
    await commands.get("refactor")?.execute({
      sessionID: "ses_refactor",
      prompt: { text: "src/auth/handler.ts" },
      delivery: "queue",
    } as never)

    // then
    expect(prompts).toHaveLength(1)
    expect(prompts[0]?.sessionID).toBe("ses_refactor")
    expect(prompts[0]?.text).toContain("src/auth/handler.ts")
    expect(prompts[0]?.text).not.toContain("$ARGUMENTS")
    await cleanup()
  })
})

describe("content command parsing", () => {
  test("#given a command markdown #when parsed #then description, argument-hint and the instruction body are read", () => {
    // given
    const markdown = ["---", "description: A test command.", "argument-hint: <target>", "---", "", "<command-instruction>", "Do the thing for $ARGUMENTS", "</command-instruction>"].join("\n")

    // when
    const frontmatter = parseCommandFrontmatter(markdown)
    const instruction = extractCommandInstruction(markdown)

    // then
    expect(frontmatter).toEqual({ description: "A test command.", argumentHint: "<target>" })
    expect(instruction).toBe("Do the thing for $ARGUMENTS")
  })

  test("#given a content root #when commands are read #then every markdown file yields a command", () => {
    // given
    const contentRoot = makeContentRoot([], ["handoff", "publish"])

    // when
    const commands = readContentCommands(join(contentRoot, "commands"))

    // then
    expect(commands.map((command) => command.name)).toEqual(["handoff", "publish"])
    expect(commands.every((command) => command.argumentHint === "<target>")).toBe(true)
  })
})
