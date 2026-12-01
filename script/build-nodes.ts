export type BuildNode = {
	id: string
	command: string
	args: string[]
	deps: string[]
}

export const BUILD_NODES: BuildNode[] = [
	{ id: "lsp-tools-mcp", command: "bun", args: ["run", "build:lsp-tools-mcp"], deps: [] },
	// V2 port (task 18): entry points retargeted from the removed V1-line sources
	// (the former V1 index, tui and CLI entries) to the V2 plugin entries.
	// The V1 CLI nodes ("cli", "cli-node") are dropped: the `omo` CLI is a thin wrapper
	// around omo-native and was never part of the port scope. Full retarget
	// (package.json exports, installer) is finalized in task 22.
	{ id: "index", command: "bun", args: ["build", "packages/omo-opencode/src/v2/index.ts", "--outdir", "dist", "--target", "bun", "--format", "esm", "--external", "zod", "--external", "@opencode/plugin", "--external", "@opencode/plugin/tui", "--external", "@opencode/client"], deps: [] },
	// Canonical project content (.agents -> dist/content). Independent of the plugin bundle:
	// `registerSkills` / `registerCommands` resolve it from the built dist at runtime.
	{ id: "content", command: "bun", args: ["run", "build:content"], deps: [] },
	{ id: "shared-skills-assets", command: "bun", args: ["run", "build:shared-skills-assets"], deps: ["index"] },
	{ id: "node-require-shim", command: "bun", args: ["run", "build:node-require-shim"], deps: ["index"] },
	{ id: "declarations", command: "tsc", args: ["--emitDeclarationOnly"], deps: [] },
]

/**
 * A profile names the nodes a consumer actually needs; its dependency closure is added
 * automatically.
 *
 * The former `omo-native` binary profile went away with the compiled-binary release path
 * (task 21): there is no artifact left that consumes a partial node subset.
 */
export const BUILD_PROFILES: Record<string, readonly string[]> = {}

export function selectBuildNodes(
	graph: readonly BuildNode[],
	profile: string | undefined,
	profiles: Record<string, readonly string[]> = BUILD_PROFILES,
): BuildNode[] {
	if (profile === undefined || profile === "") return [...graph]
	const requested = profiles[profile]
	if (requested === undefined) {
		throw new Error(`unknown build profile: ${profile} (known: ${Object.keys(profiles).join(", ")})`)
	}
	const byId = new Map(graph.map((node) => [node.id, node]))
	const keep = new Set<string>()
	const visit = (id: string): void => {
		if (keep.has(id)) return
		const node = byId.get(id)
		if (node === undefined) throw new Error(`build profile ${profile} names an unknown node: ${id}`)
		keep.add(id)
		for (const dep of node.deps) visit(dep)
	}
	for (const id of requested) visit(id)
	return graph.filter((node) => keep.has(node.id))
}
