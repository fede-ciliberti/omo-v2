#!/usr/bin/env bun
// script/build-content.ts
// Copies the canonical project content (.agents/skills + .agents/command) into the packaged
// dist/content tree. `.agents` stays the single source of truth: no copy of it is committed
// under packages/, and the build output is what `registerSkills` / `registerCommands` read
// from an installed plugin (a consumer project with its own `.agents` still wins).

import { cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export type BuildContentResult = {
	readonly skills: string[];
	readonly commands: string[];
};

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

async function listDirectories(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { withFileTypes: true });
	return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

async function listMarkdownFiles(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { withFileTypes: true });
	return entries
		.filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
		.map((entry) => entry.name)
		.sort();
}

async function isEmptyDirectory(dir: string): Promise<boolean> {
	try {
		return (await readdir(dir)).length === 0;
	} catch {
		return true;
	}
}

/**
 * Copy `.agents/skills/*` and `.agents/command/*.md` into `<outputRoot>/skills` and
 * `<outputRoot>/commands`. Throws when either source tree is missing or empty so a broken
 * checkout fails the build instead of shipping an incomplete content bundle.
 */
export async function buildContent(
	root: string = repoRoot,
	outputRoot: string = join(root, "dist", "content"),
): Promise<BuildContentResult> {
	const sourceSkills = join(root, ".agents", "skills");
	const sourceCommands = join(root, ".agents", "command");

	for (const source of [sourceSkills, sourceCommands]) {
		const info = await stat(source).catch(() => null);
		if (info === null || !info.isDirectory()) {
			throw new Error(`build:content: missing source directory ${source}`);
		}
	}

	const skillNames = await listDirectories(sourceSkills);
	const commandNames = await listMarkdownFiles(sourceCommands);
	if (skillNames.length === 0) throw new Error(`build:content: no skills found under ${sourceSkills}`);
	if (commandNames.length === 0) throw new Error(`build:content: no commands found under ${sourceCommands}`);

	const targetSkills = join(outputRoot, "skills");
	const targetCommands = join(outputRoot, "commands");
	await rm(targetSkills, { recursive: true, force: true });
	await rm(targetCommands, { recursive: true, force: true });
	await mkdir(targetSkills, { recursive: true });
	await mkdir(targetCommands, { recursive: true });

	for (const name of skillNames) {
		await cp(join(sourceSkills, name), join(targetSkills, name), { recursive: true });
	}
	for (const name of commandNames) {
		await cp(join(sourceCommands, name), join(targetCommands, name));
	}

	const empty = await isEmptyDirectory(targetSkills);
	if (empty) throw new Error(`build:content: produced an empty ${targetSkills}`);

	return { skills: skillNames, commands: commandNames };
}

if (import.meta.main) {
	const result = await buildContent();
	process.stdout.write(
		`build:content: ${result.skills.length} skills, ${result.commands.length} commands -> dist/content\n`,
	);
}
