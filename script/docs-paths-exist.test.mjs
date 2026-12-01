import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const docsRoot = join(repoRoot, "docs")

// Backticked repo paths a doc claims exist. Placeholders (`*`, `{}`, `<x>`) are skipped:
// they describe a shape, not a file.
const sourcePath = /`((?:packages|script|tests)\/[^`\s*{}<>]+)`/g

export function citedPaths(markdown) {
  return [...markdown.matchAll(sourcePath)].map((match) => match[1].replace(/\/$/, ""))
}

function markdownFiles(dir) {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...markdownFiles(path))
      continue
    }
    if (entry.isFile() && entry.name.endsWith(".md")) files.push(path)
  }
  return files
}

const docs = markdownFiles(docsRoot)

describe("documentation cited paths", () => {
  test("the docs tree is not empty", () => {
    expect(docs.length).toBeGreaterThan(0)
  })

  for (const doc of docs) {
    test(`resolves source paths cited in ${relative(repoRoot, doc)}`, () => {
      const cited = citedPaths(readFileSync(doc, "utf8"))
      expect(cited.filter((path) => !existsSync(join(repoRoot, path)))).toEqual([])
    })
  }

  test("rejects a missing cited path while retaining a real one", () => {
    const cited = citedPaths(
      "see `packages/nope-does-not-exist/x.ts` and `packages/omo-opencode/src/v2/index.ts` and `packages/*/src`",
    )
    expect(cited.filter((path) => !existsSync(join(repoRoot, path)))).toEqual([
      "packages/nope-does-not-exist/x.ts",
    ])
  })
})
