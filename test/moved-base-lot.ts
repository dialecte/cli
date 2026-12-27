/**
 * A store lot proven by `tdd red` and `tdd green` and committed on `feat/x`, and the ways its base `main` moves under
 * it. The workspace stubs the environment: the caller restores it (`vi.unstubAllEnvs`).
 */
import { chmodSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runTdd } from '../src/commands/tdd.ts'
import { readIdentity } from '../src/lib/store/identity.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { createStationLot } from './lot-station-workspace.ts'
import {
	BASE_FILES,
	LOT_BRANCH,
	LOT_DELETED_FILE,
	LOT_PRODUCTION_FILES,
	LOT_STUB_FILES,
	LOT_TEST_FILES,
	MOVED_BASE_NOW,
	statusOf,
} from './moved-base-lot.constants.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { createLotVitestPackage } from './tdd-store-lot-package.ts'

import type { StationLot } from './lot-station-workspace.types.ts'
import type { MovedBaseLot } from './moved-base-lot.types.ts'

/** The lot, its identity recording the commit of `main` it was cut from unless `recordCut` is false. */
export async function createMovedBaseLot(
	params: { recordCut?: boolean } = {},
): Promise<MovedBaseLot> {
	const { root, lot } = createLotVitestPackage({ files: BASE_FILES })
	const cut = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	if (params.recordCut ?? true) recordCut({ lot, commit: cut })
	git({ root, args: ['switch', '-q', '-c', LOT_BRANCH] })
	writeFiles({ root, files: { ...LOT_TEST_FILES, ...LOT_STUB_FILES } })
	rmSync(join(root, LOT_DELETED_FILE))
	await passingTdd({ root, verb: 'red' })
	writeFiles({ root, files: LOT_PRODUCTION_FILES })
	await passingTdd({ root, verb: 'green' })
	commitAll({ root, message: 'feat: the lot' })
	return { root, lot, cut }
}

/**
 * A store lot on `feat/x` of a vitest package declaring a hook list, its cut recorded, whose committed change is the
 * production file `src/status.ts` alone: no test file of its own.
 */
export function createProductionOnlyLot(): MovedBaseLot {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/status.ts': statusOf('one') },
		dialecte: { gate: { hook: [{ name: 'check', run: 'true' }] } },
	})
	const cut = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	recordCut({ lot, commit: cut })
	git({ root, args: ['switch', '-q', '-c', LOT_BRANCH] })
	writeFiles({ root, files: { 'src/status.ts': statusOf('two') } })
	commitAll({ root, message: 'feat: the lot' })
	return { root, lot, cut }
}

/** The lot's `identity.json` written again as a whole document whose `base.commit` is `commit` (null: no cut). */
export function recordCut(params: {
	lot: Pick<StationLot, 'lotFolder'>
	commit: string | null
}): void {
	const { lot, commit } = params
	const file = join(lot.lotFolder, STORE_FILES.identity)
	const identity = JSON.parse(readFileSync(file, 'utf8')) as { base: { ref: string } }
	chmodSync(file, 0o644)
	writeFileSync(
		file,
		`${JSON.stringify({ ...identity, base: { ref: identity.base.ref, commit } })}\n`,
	)
	if (readIdentity({ lotFolder: lot.lotFolder })?.base.commit !== commit)
		throw new Error(`the identity of ${lot.lotFolder} does not record ${commit}`)
}

/**
 * A store lot on `feat/x` of a repository whose `main` holds `files`, with no runner and no proof; its identity records
 * that commit of `main` as its cut unless `recordCut` is false.
 */
export function createCutLot(params: {
	files: Record<string, string>
	recordCut: boolean
}): MovedBaseLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	const root = lot.cwd
	writeFiles({ root, files: params.files })
	commitAll({ root, message: 'feat: the base' })
	const cut = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
	if (params.recordCut) recordCut({ lot, commit: cut })
	git({ root, args: ['switch', '-q', '-c', LOT_BRANCH] })
	return { root, lot, cut }
}

/** `files` committed and `deleted` removed on `main`, then the branch checked out before again. */
export function landOnMain(params: {
	root: string
	files: Record<string, string>
	deleted?: string[]
}): void {
	const { root, files, deleted = [] } = params
	git({ root, args: ['switch', '-q', 'main'] })
	writeFiles({ root, files })
	for (const file of deleted) rmSync(join(root, file))
	commitAll({ root, message: 'feat: landed on main' })
	git({ root, args: ['switch', '-q', '-'] })
}

/**
 * What a `tdd green` answer says of the files that arrived: every `refused`, `arrived` and `route:` line and every line
 * naming one of `files`, each cut to the first of `prefixes` it starts with (a failure detail follows), and the
 * summary's arrived suffix (empty without one).
 */
export function arrivedViewOf(params: { output: string; files: string[]; prefixes: string[] }): {
	lines: string[]
	suffix: string
} {
	const { output, files, prefixes } = params
	const all = output.split('\n')
	const summary = all.find((line) => line.startsWith('tdd green: ')) ?? ''
	const at = summary.indexOf('; arrived')
	const lines = all
		.filter((line) => line !== summary)
		.filter(
			(line) =>
				/^(refused|arrived|route:) /.test(line) || files.some((file) => line.includes(file)),
		)
		.map((line) => prefixes.find((prefix) => line.startsWith(prefix)) ?? line)
	return { lines, suffix: at < 0 ? '' : summary.slice(at) }
}

/** `main` merged into the branch: committed unless `commit` is false, or squashed (which never commits). */
export function mergeMain(params: { root: string; commit?: boolean; squash?: boolean }): void {
	const { root, commit = true, squash = false } = params
	const committing = commit ? ['-m', 'chore: merge main'] : ['--no-commit']
	const args = squash ? ['--squash'] : ['--no-ff', ...committing]
	git({ root, args: ['merge', '-q', '--no-verify', ...args, 'main'] })
}

function commitAll(params: { root: string; message: string }): void {
	const { root, message } = params
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', message] })
}

/** A tdd run that must pass: throws with its output otherwise, so a fixture never stands half made. */
async function passingTdd(params: { root: string; verb: 'red' | 'green' }): Promise<void> {
	const { root, verb } = params
	const result = await runTdd({ cwd: root, argv: [verb], now: () => MOVED_BASE_NOW })
	if (result.exitCode !== 0)
		throw new Error(`tdd ${verb} failed (${result.exitCode}): ${result.output}`)
}
