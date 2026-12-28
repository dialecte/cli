/**
 * A lot in a linked git worktree of a repository with a `package.json`, so a station start has skills to judge; the
 * syncs of its checkouts and what a case reads back.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runLot } from '../src/commands/lot.ts'
import { runSync } from '../src/commands/skills.ts'
import { findPackageFolder } from '../src/lib/find-package-folder.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { createLinkedTreeLot } from './station-tree-lot.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'
import type { SkillsSyncParams } from './skills-station-lot.types.ts'

/** The lot, its worktree listing nothing: the lot's own folder and `node_modules` are excluded as a repository does. */
export function createSkillsLot(): StationLot {
	const lot = createLinkedTreeLot()
	appendFileSync(
		join(lot.workspace.repository, '.git', 'info', 'exclude'),
		'.dialecte/\nnode_modules/\n',
	)
	return lot
}

/** The entry of the cli under test, as the printed command names it when the cli runs from its sources. */
export function runningCliEntry(): string {
	return join(findPackageFolder(), 'src', 'cli.ts')
}

export function syncSkillsAt(params: SkillsSyncParams): void {
	runSync({
		argv: ['--agent', params.agents, '--no-agents-file'],
		cwd: params.folder,
		vendor: params.vendor,
		runningPackage: findPackageFolder(),
	})
}

/** The manifest of `skillsFolder` in `folder` rewritten by `change`. */
export function editManifest(params: {
	folder: string
	skillsFolder: string
	change: (manifest: Record<string, unknown>) => Record<string, unknown>
}): void {
	const path = join(params.folder, params.skillsFolder, '.dialecte-skills.json')
	const manifest = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
	writeFileSync(path, JSON.stringify(params.change(manifest)))
}

export function commitAll(folder: string): void {
	git({ root: folder, args: ['add', '-A'] })
	git({ root: folder, args: ['commit', '-q', '-m', 'chore: skills'] })
}

/** `paths` committed whatever the exclude file says: a sync of a linked worktree keeps its outputs out of git's lists. */
export function commitForced(params: { folder: string; paths: string[] }): void {
	git({ root: params.folder, args: ['add', '-f', '--', ...params.paths] })
	git({ root: params.folder, args: ['commit', '-q', '-m', 'chore: skills'] })
}

/** Agents a target (the main checkout's manifest), claude committed in the lot's worktree, `.agents/skills` missing. */
export function claudeCommittedAgentsMissing(): StationLot {
	const lot = createSkillsLot()
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'agents', vendor: undefined })
	syncSkillsAt({ folder: lot.worktree, agents: 'claude', vendor: 'anthropic' })
	commitForced({ folder: lot.worktree, paths: ['.claude'] })
	return lot
}

/** The agents manifest committed without a vendor, claude a target of the main checkout, a vendor known there. */
export function agentsCommittedClaudeMissing(): StationLot {
	const lot = createSkillsLot()
	writeFiles({
		root: lot.worktree,
		files: { '.agents/skills/.dialecte-skills.json': '{ "installed": [] }\n' },
	})
	commitAll(lot.worktree)
	syncSkillsAt({ folder: lot.workspace.repository, agents: 'claude', vendor: 'anthropic' })
	return lot
}

/** The command a refused start prints; undefined when the output holds none. */
export function printedCommandOf(output: string): string | undefined {
	return /; nothing started; run (.*), then start again$/.exec(output)?.[1]
}

/** Each file git tracks under `folder`, with its text on disk. */
export function trackedTextsOf(params: { worktree: string; folder: string }): [string, string][] {
	return git({ root: params.worktree, args: ['ls-files', '--', params.folder] })
		.split('\n')
		.filter((path) => path !== '')
		.map((path) => [path, readFileSync(join(params.worktree, path), 'utf8')])
}

export function startStation(params: { lot: StationLot; station: string }): CommandResult {
	return runLot({
		// a simulated lot has no worktree: its verbs run from the repository
		cwd: params.lot.inWorktree ? params.lot.worktree : params.lot.cwd,
		argv: ['station', params.lot.name, 'start', params.station, '--step', '1'],
	})
}

export function eventsTextOf(lot: StationLot): string {
	return existsSync(lot.eventsFile) ? readFileSync(lot.eventsFile, 'utf8') : ''
}

export function statusOf(folder: string): string {
	return git({ root: folder, args: ['status', '--porcelain', '--untracked-files=all'] })
}
