/**
 * A vitest package that is the worktree of a working store lot, for the tdd tests whose `accept` or `revised` entries
 * must count: the lot store holds their evidence only when the lot's verbs record them, never
 * when the lot file is written by hand. The scratch repository keeps its own `.git` folder (the ledger stays at
 * `.git/dialecte-tdd.json`); the lot's identity names it as the worktree and `.dialecte/lot` links it to the lot
 * folder, so tdd and the verbs reach the store. The workspace stubs the environment (`XDG_STATE_HOME`, git's config):
 * the caller restores it (`vi.unstubAllEnvs`).
 */
import { mkdirSync, symlinkSync } from 'node:fs'
import { basename, join } from 'node:path'

import { lotCommand } from './lot-command.ts'
import { createStationLot } from './lot-station-workspace.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { VITEST_FOLDER } from './scratch-vitest-package.constants.ts'
import {
	ACCEPT_PERSON,
	REVISED_IN_STATION_AT,
	TEST_WRITER_START,
} from './tdd-store-lot-package.constants.ts'

import type { RebuiltLot } from './carry-tdd-workspace.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'

/** The lot's worktree (a vitest package whose base commit holds `files`, with `dialecte` in its package.json) and the lot. */
export function createLotVitestPackage(
	params: { files?: Record<string, string>; dialecte?: Record<string, unknown> } = {},
): { root: string; lot: StationLot } {
	const lot = createStationLot({ repositoryIsWorktree: true })
	const root = lot.cwd
	writeFiles({
		root,
		files: {
			'package.json': `${JSON.stringify(
				{
					name: 'demo',
					type: 'module',
					devDependencies: { vitest: '^4.1.8' },
					...(params.dialecte && { dialecte: params.dialecte }),
				},
				null,
				'\t',
			)}\n`,
			'.gitignore': 'node_modules\n.dialecte/\n',
			...params.files,
		},
	})
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a vitest package'] })
	mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true })
	symlinkSync(VITEST_FOLDER, join(root, 'node_modules', 'vitest'))
	symlinkSync(join('..', 'vitest', 'vitest.mjs'), join(root, 'node_modules', '.bin', 'vitest'))
	mkdirSync(join(root, '.dialecte'), { recursive: true })
	symlinkSync(lot.lotFolder, join(root, '.dialecte', 'lot'))
	return { root, lot }
}

/** A lot verb run in `root` that must succeed: throws with its output otherwise, so a fixture never stands half made. */
export async function lotVerbIn(params: {
	root: string
	argv: string[]
	now: Date
}): Promise<void> {
	const result = await lotCommand({ cwd: params.root, argv: params.argv, now: params.now })
	if (result.exitCode !== 0)
		throw new Error(`lot ${params.argv.join(' ')} failed (${result.exitCode}): ${result.output}`)
}

/** The lot's test-writer station started from its worktree (the lot named by its full name). */
export async function startTestWriter(params: {
	root: string
	lot: Pick<StationLot, 'name'>
}): Promise<void> {
	await lotVerbIn({
		root: params.root,
		argv: ['station', params.lot.name, 'start', 'test-writer', '--step', '1'],
		now: TEST_WRITER_START,
	})
}

/** `entries` (a case, a file or a glob, each with its reason) declared revised by `lot revised` in the worktree. */
export async function reviseEntries(params: {
	root: string
	entries: ReadonlyArray<{ case: string; reason: string }>
}): Promise<void> {
	for (const entry of params.entries)
		await lotVerbIn({
			root: params.root,
			argv: ['revised', entry.case, entry.reason],
			now: REVISED_IN_STATION_AT,
		})
}

/** `entries` declared revised as a lot does it: its test-writer station started, then `lot revised` for each. */
export async function reviseInStation(params: {
	root: string
	lot: Pick<StationLot, 'name'>
	entries: ReadonlyArray<{ case: string; reason: string }>
}): Promise<void> {
	await startTestWriter(params)
	await reviseEntries(params)
}

/** `lot accept <case> <reason>` in the worktree: the evidence a tdd red recorded (the base verdict) makes it count. */
export async function acceptOnEvidence(params: {
	root: string
	testCase: string
	reason: string
	now: Date
}): Promise<void> {
	await lotVerbIn({
		root: params.root,
		argv: ['accept', params.testCase, params.reason],
		now: params.now,
	})
}

/**
 * A person's accept of `testCase` in the lot, signed from the lot repository's main checkout (`lot accept <case>
 * <reason> --by <person> --lot <lot>`), at `now` (`REVISED_IN_STATION_AT` unless said).
 * The verb's exit code: the case asserts it, so a refused accept fails it on an assertion.
 */
export async function personAcceptIn(params: {
	lot: Pick<RebuiltLot, 'start' | 'lotFolder'>
	testCase: string
	reason: string
	now?: Date
}): Promise<number> {
	const result = await lotCommand({
		cwd: params.lot.start.repository,
		argv: [
			'accept',
			params.testCase,
			params.reason,
			'--by',
			ACCEPT_PERSON,
			'--lot',
			basename(params.lot.lotFolder),
		],
		now: params.now ?? REVISED_IN_STATION_AT,
	})
	return result.exitCode
}
