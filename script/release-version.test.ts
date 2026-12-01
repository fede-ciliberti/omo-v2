import { expect, test } from "bun:test"
import { resolveReleaseVersion } from "./release-version.mjs"

test("a prerelease version maps to its channel dist tag", () => {
  expect(resolveReleaseVersion("5.0.0-beta.62")).toEqual({ version: "5.0.0-beta.62", distTag: "beta" })
  expect(resolveReleaseVersion("5.0.0-rc.2")).toEqual({ version: "5.0.0-rc.2", distTag: "rc" })
})

test("a stable version carries no dist tag and never advances latest from a prerelease", () => {
  expect(resolveReleaseVersion("5.0.0").distTag).toBe("")
  expect(() => resolveReleaseVersion("5.0.0-latest.1")).toThrow()
})

test("malformed versions are rejected before any registry write", () => {
  for (const version of ["5.0.0.0", "05.0.0", "5.0.0-beta.01", "5.0.0-Beta!", "v5.0.0"]) {
    expect(() => resolveReleaseVersion(version)).toThrow()
  }
})
