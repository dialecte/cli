/** A scratch workspace for the brief checks: one real repository, a brief folder, a plan, the state folder of the test. */
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { publishLotFolder } from '../src/lib/store/store-folder.ts'
import {
	BRIEF_FILE,
	BRIEF_FOLDER,
	PLAN_FILE,
	PLAN_TEXT,
	REPOSITORY_FILES,
	REPOSITORY_FOLDER,
	VALID_BRIEF,
} from './brief-workspace.constants.ts'
import { headOf, storeOf } from './handover-store-scenario.ts'
import {
	git,
	initializeRepository,
	isolateGitConfig,
	temporaryFolder,
	writeFiles,
} from './scratch-repository.ts'
import { entryOf, identityOf, transitionOf, writeRecordFile } from './store-records.ts'

import { vi } from 'vitest'

import type { LotStatusRefusal } from '../src/factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StoreEntry } from '../src/lib/handover/handover.types.ts'
import type { Transition } from '../src/lib/store/store.types.ts'
import type { BriefWorkspace } from './brief-workspace.types.ts'

/**
 * A workspace with a repository on `main` (one commit), a brief folder holding `plan.md`, and `XDG_STATE_HOME`
 * pointing into the test's own folder. The caller restores the environment (`vi.unstubAllEnvs`).
 */
export function createBriefWorkspace(params: { repositoryFolder?: string } = {}): BriefWorkspace {
	isolateGitConfig()
	const root = temporaryFolder('dialecte-brief-')
	const state = join(root, 'state')
	vi.stubEnv('XDG_STATE_HOME', state)
	const workspace = join(root, 'ws')
	const repository = initializeRepository({
		root: join(workspace, params.repositoryFolder ?? REPOSITORY_FOLDER),
		files: { ...REPOSITORY_FILES },
	})
	const briefFolder = join(workspace, BRIEF_FOLDER)
	mkdirSync(briefFolder, { recursive: true })
	writeFileSync(join(briefFolder, PLAN_FILE), PLAN_TEXT)
	const registry = storeOf(repository)
	return {
		workspace,
		repository,
		briefFolder,
		briefPath: join(briefFolder, BRIEF_FILE),
		store: join(registry, '..', 'dialecte-lots'),
		registry,
		commit: headOf(repository),
		storeList: join(state, 'dialecte', 'lot-stores'),
	}
}

/** The valid brief with `overrides` applied; a key given as `undefined` is left out. */
export function briefWith(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries({ ...VALID_BRIEF, ...overrides }).filter(([, value]) => value !== undefined),
	)
}

/** Writes the brief (an object as JSON, a string as is) to the workspace's brief file; its path. */
export function writeBriefFile(params: {
	workspace: BriefWorkspace
	brief: Record<string, unknown> | string
}): string {
	const text =
		typeof params.brief === 'string' ? params.brief : `${JSON.stringify(params.brief, null, 2)}\n`
	writeFileSync(params.workspace.briefPath, text)
	return params.workspace.briefPath
}

/**
 * Writes the brief and gives the arguments of `checkBrief` for it, read from a folder that is not the brief's
 * (the call itself stays in the test, inside its `expect`).
 */
export function checkArgumentsOf(params: {
	workspace: BriefWorkspace
	brief: Record<string, unknown> | string
	caseInsensitive?: boolean
}): { briefPath: string; cwd: string; caseInsensitive: boolean | undefined } {
	return {
		briefPath: writeBriefFile({ workspace: params.workspace, brief: params.brief }),
		cwd: temporaryFolder('dialecte-cwd-'),
		caseInsensitive: params.caseInsensitive,
	}
}

/**
 * A lot of the workspace's store, written with the store's own folder builder: its brief holds `scope`, its first
 * transition is `working`, `later` follow as transitions 2, 3, ...; a registry entry when `registry` is given. The
 * lot folder's path.
 */
export function writeStoreLot(params: {
	workspace: BriefWorkspace
	name: string
	scope: string[]
	branch?: string
	simulated?: boolean
	later?: Transition[]
	registry?: StoreEntry['state']
	/** The repository the identity names; the fixed `/work/repo` of the records when left out. */
	repository?: string
	/** The worktree the identity names; `<workspace>/.worktrees/<name>` when left out. */
	worktree?: string
	/** The identity's feature; the fixed one of the records when left out. */
	feature?: string
	/** The identity's base; the fixed one of the records when left out. */
	base?: { ref: string; commit: string; branch?: string }
	/** Brief fields over the valid brief's (its public text, its lots), as a start with them would publish. */
	brief?: Record<string, unknown>
}): string {
	const { workspace, name } = params
	const simulated = params.simulated ?? false
	mkdirSync(workspace.store, { recursive: true })
	const brief = briefWith({
		scope: params.scope,
		lots: [{ paths: params.scope, message: 'feat: x' }],
		...params.brief,
	})
	const briefText = `${JSON.stringify(brief, null, 2)}\n`
	const published = publishLotFolder({
		store: workspace.store,
		name,
		brief: briefText,
		plan: PLAN_TEXT,
		firstTransition: { ...transitionOf({ seq: 1, kind: 'start' }), simulated },
		identity: {
			...identityOf({ name }),
			// the hash `lot start` records: the sha256 of the brief bytes it published
			briefHash: createHash('sha256').update(briefText).digest('hex'),
			...(params.repository !== undefined && { repository: params.repository }),
			...(params.feature !== undefined && { feature: params.feature }),
			...(params.base !== undefined && { base: params.base }),
			branch: params.branch ?? `feat/${name}`,
			simulated,
			worktree: simulated
				? null
				: (params.worktree ?? join(workspace.workspace, '.worktrees', name)),
		},
	})
	if (!published) throw new Error(`the lot ${name} exists already`)
	const lotFolder = join(workspace.store, name)
	for (const transition of params.later ?? [])
		writeRecordFile({
			folder: lotFolder,
			name: `transitions/${String(transition.seq).padStart(6, '0')}.json`,
			text: `${JSON.stringify({ ...transition, simulated })}\n`,
		})
	if (params.registry) {
		// a registry entry is named after its file: `<entry name>.json`, the name field the same (here the lot's name)
		const entry = { ...entryOf({ state: params.registry, folder: lotFolder }), name }
		writeRecordFile({
			folder: workspace.registry,
			name: `${entry.name}.json`,
			text: JSON.stringify(entry),
		})
	}
	return lotFolder
}

/**
 * The checkout at `root` names `branch` as its base branch: the branch made at HEAD, `package.json` written and left
 * uncommitted.
 */
export function nameBaseBranch(params: { root: string; branch: string }): void {
	git({ root: params.root, args: ['branch', params.branch] })
	writeFiles({
		root: params.root,
		files: {
			'package.json': `${JSON.stringify({ name: 'scratch', dialecte: { baseBranch: params.branch } })}\n`,
		},
	})
}

/** `<rule>:<first segment of the field>` of each refusal, sorted: what a table row compares. */
export function refusalKeysOf(refused: readonly LotStatusRefusal[]): string[] {
	return refused
		.map((refusal) => `${refusal.rule}:${refusal.field.split(/[.[]/)[0]}`)
		.sort((first, second) => first.localeCompare(second))
}

/**
 * A store lot as `writeStoreLot` writes it, whose worktree (a scratch folder outside `.worktrees`, unless given) holds a
 * `.git` file naming no git folder: git refuses it, so the lot's work does not read, its forecast reads unknown and an
 * overlap with it still holds (fails closed). A lot still starting has no worktree on disk at all, and holds nothing
 * (33CO 4.7).
 */
export function writeHeldStoreLot(params: Parameters<typeof writeStoreLot>[0]): string {
	const worktree = params.worktree ?? temporaryFolder('dialecte-held-worktree-')
	const lotFolder = writeStoreLot({ ...params, worktree })
	holdWorkOf({ workspace: params.workspace, name: params.name, worktree })
	return lotFolder
}

/** Makes a store lot's worktree hold a `.git` file naming no git folder (see `writeHeldStoreLot`). */
export function holdWorkOf(params: {
	workspace: BriefWorkspace
	name: string
	worktree?: string
}): void {
	const worktree = params.worktree ?? join(params.workspace.workspace, '.worktrees', params.name)
	mkdirSync(worktree, { recursive: true })
	writeFileSync(join(worktree, '.git'), `gitdir: ${join(worktree, 'no-git-folder')}\n`)
}
