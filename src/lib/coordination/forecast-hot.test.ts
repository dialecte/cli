/** The hot-file entries of a pair line: the policy's owner table against the own shared paths of two lots (P4). */
import { realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	FORECAST_NOW,
	OTHER_B,
	SHARED_LINE10_B,
	SHARED_LINE1_A,
	SHARED_LINE2_A,
	SHARED_LINE2_B,
} from '../../../test/forecast-workspace.constants.ts'
import {
	createForecastWorkspace,
	startForecastLot,
	workInLot,
} from '../../../test/forecast-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { forecastLot } from './forecast.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ForecastTestLot, ForecastWorkspace } from '../../../test/forecast-workspace.types.ts'
import type { ForecastRunLine, HotFileEntry } from './forecast.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const POLICY_FILE_NAME = 'dialecte-policy.json'
const UNREADABLE_PREFIX = 'hot-file owners cannot be read: '
const SCHEMA_PROBLEM_START = ':2: schema: '
const SCHEMA_PROBLEM_END =
	':2: schema: schema 2 is not the version this cli reads (1): upgrade the cli'
const SCHEMA_2_POLICY = '{\n  "schema": 2\n}\n'

/** A policy file holding the owner table, written whole. */
function policyOf(table: Record<string, unknown>): string {
	return `{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": ${JSON.stringify(table)}\n  }\n}\n`
}

/** A step writing the policy text into the repository's git folder. */
function policyInstallerOf(text: string): (params: { workspace: ForecastWorkspace }) => void {
	return ({ workspace }) =>
		writeFileSync(join(workspace.repository, '.git', POLICY_FILE_NAME), text)
}

const SHARED_TABLE = policyOf({ 'src/shared.ts': { owner: 'E' } })
const SHARED_ENTRY = { path: 'src/shared.ts', glob: 'src/shared.ts', owner: 'E' }

/** The refusal's three parts of an unknown pair's reason, or undefined when it has none. */
function reasonPartsOf(line: ForecastRunLine): Record<string, string> | undefined {
	if (line.reason === undefined) return undefined
	const cut = line.reason.lastIndexOf(SCHEMA_PROBLEM_START)
	return {
		prefix: line.reason.slice(0, UNREADABLE_PREFIX.length),
		file: line.reason.slice(UNREADABLE_PREFIX.length, cut),
		end: line.reason.slice(cut),
	}
}

/** What the run says about the hot rows: the verdicts, and the pair's hot keys, entries and reason. */
type HotSummary = {
	run: string
	main: string | undefined
	mainKeys: string[]
	pair: string | undefined
	pairKeys: string[]
	hot: HotFileEntry[] | undefined
	reason: Record<string, string> | undefined
}

/** The summary of a run. */
function summaryOf(params: { lines: readonly ForecastRunLine[]; verdict: string }): HotSummary {
	const pair = params.lines[1]
	return {
		run: params.verdict,
		main: params.lines[0]?.verdict,
		mainKeys: Object.keys(params.lines[0] ?? {}).filter(isHotKey),
		pair: pair?.verdict,
		pairKeys: Object.keys(pair ?? {}).filter(isHotKey),
		hot: pair?.hot,
		reason: pair === undefined ? undefined : reasonPartsOf(pair),
	}
}

/** Whether a line key is one of the hot keys. */
function isHotKey(key: string): boolean {
	return key === 'hot' || key === 'moreHot'
}

type HotCase = {
	name: string
	work: (params: { first: ForecastTestLot; second: ForecastTestLot }) => void
	/** Writes the policy file after the work; absent: no file. */
	installPolicy?: (params: { workspace: ForecastWorkspace }) => void
	mainOnly?: true
	expected: (params: { workspace: ForecastWorkspace }) => HotSummary
}

/** F-1's work: A edits line 1 (uncommitted), B line 10 (committed): the pair is clean and shares `src/shared.ts`. */
function cleanSharingWork(params: { first: ForecastTestLot; second: ForecastTestLot }): void {
	workInLot({ lot: params.first, files: { 'src/shared.ts': SHARED_LINE1_A } })
	workInLot({ lot: params.second, files: { 'src/shared.ts': SHARED_LINE10_B }, commit: true })
}

/** Both lots edit line 2 of `src/shared.ts`: the pair conflicts. */
function conflictWork(params: { first: ForecastTestLot; second: ForecastTestLot }): void {
	workInLot({ lot: params.first, files: { 'src/shared.ts': SHARED_LINE2_A } })
	workInLot({ lot: params.second, files: { 'src/shared.ts': SHARED_LINE2_B } })
}

const PLAIN_CLEAN = {
	run: 'clean',
	main: 'clean',
	mainKeys: [],
	pair: 'clean',
	pairKeys: [],
	hot: undefined,
	reason: undefined,
}

const CASES: readonly HotCase[] = [
	{
		name: 'a clean pair whose own work shares a file a key matches -> one entry with its owner, no moreHot, no hot key on the main line',
		work: cleanSharingWork,
		installPolicy: policyInstallerOf(SHARED_TABLE),
		expected: () => ({ ...PLAIN_CLEAN, pairKeys: ['hot'], hot: [SHARED_ENTRY] }),
	},
	{
		name: 'a conflict pair on a file a glob matches -> the entry holds the glob, the owner and the side',
		work: conflictWork,
		installPolicy: policyInstallerOf(policyOf({ 'src/*.ts': { owner: 'O', side: 'read' } })),
		expected: () => ({
			...PLAIN_CLEAN,
			run: 'conflict',
			pair: 'conflict',
			pairKeys: ['hot'],
			hot: [{ path: 'src/shared.ts', glob: 'src/*.ts', owner: 'O', side: 'read' }],
		}),
	},
	{
		name: 'a clean pair whose shared file no key matches -> no hot key, clean',
		work: cleanSharingWork,
		installPolicy: policyInstallerOf(policyOf({ 'doc/**': { owner: 'D' } })),
		expected: () => PLAIN_CLEAN,
	},
	{
		name: 'no policy file -> no hot key, clean',
		work: cleanSharingWork,
		expected: () => PLAIN_CLEAN,
	},
	{
		name: 'a policy file without the hotFileOwners key -> no hot key, clean',
		work: cleanSharingWork,
		installPolicy: policyInstallerOf('{\n  "schema": 1,\n  "settings": {}\n}\n'),
		expected: () => PLAIN_CLEAN,
	},
	{
		name: 'an unreadable policy file and a clean pair whose own work shares a file -> unknown, the reason names the refusal, the main line stays clean',
		work: cleanSharingWork,
		installPolicy: policyInstallerOf(SCHEMA_2_POLICY),
		expected: ({ workspace }) => ({
			...PLAIN_CLEAN,
			run: 'unknown',
			pair: 'unknown',
			reason: {
				prefix: UNREADABLE_PREFIX,
				file: realpathSync.native(join(workspace.repository, '.git', POLICY_FILE_NAME)),
				end: SCHEMA_PROBLEM_END,
			},
		}),
	},
	{
		name: 'an unreadable policy file and a pair sharing nothing -> clean, no reason',
		work({ first, second }) {
			workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE1_A } })
			workInLot({ lot: second, files: { 'src/other.ts': OTHER_B } })
		},
		installPolicy: policyInstallerOf(SCHEMA_2_POLICY),
		expected: () => PLAIN_CLEAN,
	},
	{
		name: 'an unreadable policy file and a conflict pair -> the conflict is kept, no hot key, no reason',
		work: conflictWork,
		installPolicy: policyInstallerOf(SCHEMA_2_POLICY),
		expected: () => ({ ...PLAIN_CLEAN, run: 'conflict', pair: 'conflict' }),
	},
	{
		name: 'an unreadable policy file and a run against main only -> clean',
		work: cleanSharingWork,
		installPolicy: policyInstallerOf(SCHEMA_2_POLICY),
		mainOnly: true,
		expected: () => ({ ...PLAIN_CLEAN, pair: undefined }),
	},
]

describe('the hot entries of a pair line', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const each of CASES) {
		it(each.name, () => {
			const workspace = createForecastWorkspace()
			const first = startForecastLot({ workspace, feature: 'lot-a' })
			const second = startForecastLot({ workspace, feature: 'lot-b' })
			each.work({ first, second })
			// after the lots started and worked: a refused policy file would refuse the start's settings reads
			each.installPolicy?.({ workspace })
			const run = forecastLot({
				lotFolder: first.lotFolder,
				trigger: 'forecast',
				now: () => FORECAST_NOW,
				mainOnly: each.mainOnly,
			})

			expect('refusal' in run ? run : summaryOf(run)).toEqual(each.expected({ workspace }))
		})
	}
})
