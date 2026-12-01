/** Validate the version before any release-state drafting or registry writes. */
export function resolveReleaseVersion(version) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*))?$/.exec(version)
  if (!match) throw new Error(`Invalid version: ${version}`)
  const identifiers = match[4]?.split(".") ?? []
  if (identifiers.some((part) => /^0\d+$/.test(part))) throw new Error(`Invalid numeric prerelease identifier: ${version}`)
  const distTag = identifiers[0] ?? ""
  if (distTag === "latest") throw new Error("Prereleases must not publish to latest")
  if (distTag && !/^[a-z][a-z0-9-]*$/.test(distTag)) throw new Error(`Invalid dist_tag: ${distTag}`)
  return { version, distTag }
}
