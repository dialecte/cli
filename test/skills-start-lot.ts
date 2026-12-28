/** A repository with a `package.json` for `lot start` and `worktree add`, and what a case reads of the new worktree. */
import { readFileSync, realpathSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'

import { runLot } from '../src/commands/lot.ts'
import { runWorktreeAdd } from '../src/commands/worktree.ts'
import { STORE_FOLDER } from '../src/lib/store/store.constants.ts'
import { briefWith, createBriefWorkspace, writeBriefFile } from './brief-workspace.ts'
import { createStartWorkspace } from './lot-start-workspace.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { commitForced, syncSkillsAt } from './skills-station-lot.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { NpmRunner } from '../src/lib/worktree/worktree.types.ts'
import type { StartWorkspace } from './lot-start-workspace.types.ts'
import type { SkillsSyncParams } from './skills-station-lot.types.ts'

/**
 * The workspace of a start whose repository holds a `package.json` and `files`, all committed; `repositoryFolder` names
 * the repository's folder in the workspace.
 */
export function createSkillsStart(
	params: { files?: Record<string, string>; repositoryFolder?: string } = {},
): StartWorkspace {
	const { files = {}, repositoryFolder } = params
	const start = repositoryFolder === undefined ? createStartWorkspace() : startIn(repositoryFolder)
	writeFiles({
		root: start.repository,
		files: { 'package.json': '{ "name": "demo", "version": "1.0.0" }\n', ...files },
	})
	git({ root: start.repository, args: ['add', '-A'] })
	git({ root: start.repository, args: ['commit', '-q', '-m', 'chore: package'] })
	return start
}

/** `createStartWorkspace` with its repository in `repositoryFolder`, the brief naming it. */
function startIn(repositoryFolder: string): StartWorkspace {
	const workspace = createBriefWorkspace({ repositoryFolder })
	writeBriefFile({ workspace, brief: briefWith({ repository: `../../${repositoryFolder}` }) })
	return {
		workspace,
		repository: realpathSync(workspace.repository),
		store: join(realpathSync(join(workspace.repository, '.git')), STORE_FOLDER),
		worktreesFolder: join(realpathSync(workspace.workspace), '.worktrees'),
		cwd: workspace.workspace,
	}
}

/** The main checkout synced, as a person does it once. */
export function syncMain(
	params: { start: StartWorkspace } & Omit<SkillsSyncParams, 'folder'>,
): void {
	const { start, ...sync } = params
	syncSkillsAt({ folder: start.repository, ...sync })
}

/** The main checkout synced and the whole `paths` of its outputs committed. */
export function syncAndCommitMain(
	params: { start: StartWorkspace; paths: string[] } & Omit<SkillsSyncParams, 'folder'>,
): void {
	const { start, paths, ...sync } = params
	syncSkillsAt({ folder: start.repository, ...sync })
	commitForced({ folder: start.repository, paths })
}

/** `lot start` of the workspace's brief. */
export function startNewLot(params: { start: StartWorkspace; argv?: string[] }): CommandResult {
	const { start } = params
	return runLot({
		cwd: start.cwd,
		argv: ['start', start.workspace.briefPath, ...(params.argv ?? [])],
	})
}

/** What `lot start --json` says of the start. */
export function startedOf(result: CommandResult): {
	exitCode: number
	lot: string
	worktree: string
	notes: string[]
} {
	const json = JSON.parse(result.output) as { lot: string; worktree: string; notes: string[] }
	return { exitCode: result.exitCode, lot: json.lot, worktree: json.worktree, notes: json.notes }
}

/** `worktree add` of the branch `feat/thing`, its card, at a fixed time. */
export function addNewWorktree(params: {
	start: StartWorkspace
	install?: NpmRunner
	argv?: string[]
}): CommandResult {
	return runWorktreeAdd({
		argv: [params.start.repository, 'feat/thing', ...(params.argv ?? [])],
		cwd: params.start.cwd,
		now: new Date('2026-11-06T10:00:00Z'),
		colour: false,
		...(params.install && { install: params.install }),
	})
}

/** The folder `worktree add` makes first in the workspace. */
export function addedWorktreeOf(start: StartWorkspace): string {
	return join(start.worktreesFolder, `0001-${basename(start.repository)}-thing`)
}

/** The lines of the card's `skills` row; none when the card has no such row. */
export function skillsRowsOf(card: string): string[] {
	// the width of the card's label column: `node_modules`, its longest label
	const labelWidth = 12
	const rows: string[] = []
	let label = ''
	for (const line of card.split('\n')) {
		if (!line.startsWith('│ ')) continue
		label = line.slice(2, 2 + labelWidth).trim() || label
		if (label === 'skills') rows.push(line.slice(4 + labelWidth, -2).trimEnd())
	}
	return rows
}

/** What git lists in the worktree, ignored paths included, beside the lot's own folder. */
export function changesOf(worktree: string): string[] {
	return git({
		root: worktree,
		args: ['status', '--porcelain', '--untracked-files=all', '--ignored'],
	})
		.split('\n')
		.filter((line) => line !== '' && !line.includes('.dialecte/'))
}

export function manifestAt(params: { folder: string; skillsFolder: string }): {
	vendor?: string
	contributing?: boolean
	installed: string[]
} {
	return JSON.parse(
		readFileSync(join(params.folder, params.skillsFolder, '.dialecte-skills.json'), 'utf8'),
	) as { vendor?: string; contributing?: boolean; installed: string[] }
}

/**
 * An `npm ci` stand-in that succeeds after removing the tree object of the worktree's `.claude`: HEAD still names its
 * commit, the folder's listing no longer reads.
 */
export function breakHeadOfClaude({ checkout }: Parameters<NpmRunner>[0]): ReturnType<NpmRunner> {
	const tree = git({ root: checkout, args: ['rev-parse', 'HEAD:.claude'] }).trim()
	const common = git({
		root: checkout,
		args: ['rev-parse', '--path-format=absolute', '--git-common-dir'],
	}).trim()
	rmSync(join(common, 'objects', tree.slice(0, 2), tree.slice(2)), { force: true })
	return { status: 0, output: '' }
}
