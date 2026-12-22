/** Main's drift is not own work, and a side git cannot read keeps the whole shared list (P4, decision D-8). */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	FORECAST_NOW,
	SHARED_LINE10_B,
	SHARED_LINE1_A,
} from '../../../test/forecast-workspace.constants.ts'
import {
	commitOnMain,
	createForecastWorkspace,
	startForecastLot,
	workInLot,
} from '../../../test/forecast-workspace.ts'
import { git } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { forecastLot } from './forecast.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ForecastWorkspace } from '../../../test/forecast-workspace.types.ts'
import type { ForecastRunLine } from './forecast.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const POLICY_FILE_NAME = 'dialecte-policy.json'
const SCHEMA_2_POLICY = '{\n  "schema": 2\n}\n'
const SHARED_POLICY =
	'{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": { "src/shared.ts": { "owner": "E" } }\n  }\n}\n'
const SHARED_ENTRY = { path: 'src/shared.ts', glob: 'src/shared.ts', owner: 'E' }

/** The lot whose forecast is read: the new lot (cut after main moved, no work) or the older lot (it holds the work). */
type DriftLots = {
	older: ReturnType<typeof startForecastLot>
	fresh: ReturnType<typeof startForecastLot>
}

/** What a line says about the hot entries: its verdict, its shared paths, its hot keys and entries, its reason. */
function pairSummaryOf(line: ForecastRunLine | undefined) {
	return {
		verdict: line?.verdict,
		shared: line?.shared,
		hotKeys: Object.keys(line ?? {}).filter((key) => key === 'hot' || key === 'moreHot'),
		hot: line?.hot,
		reason: line?.reason,
	}
}

/** The drift workspace: the older lot edits line 10 and commits, main changes line 1, then a new lot starts with no work. */
function driftWorkspaceOf(): {
	workspace: ForecastWorkspace
	older: ReturnType<typeof startForecastLot>
	fresh: ReturnType<typeof startForecastLot>
} {
	const workspace = createForecastWorkspace()
	const older = startForecastLot({ workspace, feature: 'lot-b' })
	workInLot({ lot: older, files: { 'src/shared.ts': SHARED_LINE10_B }, commit: true })
	commitOnMain({ workspace, files: { 'src/shared.ts': SHARED_LINE1_A } })
	// a lot starts from the repository's own main: bring it up to origin's, so the new lot is cut after the drift
	git({ root: workspace.repository, args: ['merge', '--ff-only', '-q', 'origin/main'] })
	const fresh = startForecastLot({ workspace, feature: 'lot-new' })
	return { workspace, older, fresh }
}

/** The pair line of the forecast of the lot read, against the other. */
function pairLineOf(params: { lotFolder: string }): ForecastRunLine | undefined {
	const run = forecastLot({
		lotFolder: params.lotFolder,
		trigger: 'forecast',
		now: () => FORECAST_NOW,
	})
	return 'refusal' in run ? undefined : run.lines[1]
}

const DRIFT_ONLY = {
	verdict: 'clean',
	shared: ['src/shared.ts'],
	hotKeys: [],
	hot: undefined,
	reason: undefined,
}

const DRIFT_CASES: readonly {
	name: string
	policy: string
	lotSeen: (lots: DriftLots) => DriftLots['older']
}[] = [
	{
		name: 'a file only main brought in common, a readable table, seen from the new lot -> clean, shared as today, no hot key',
		policy: SHARED_POLICY,
		lotSeen: ({ fresh }) => fresh,
	},
	{
		name: 'a file only main brought in common, a readable table, seen from the older lot -> clean, no hot key',
		policy: SHARED_POLICY,
		lotSeen: ({ older }) => older,
	},
	{
		name: 'a file only main brought in common, an unreadable table, seen from the new lot -> still clean, no reason',
		policy: SCHEMA_2_POLICY,
		lotSeen: ({ fresh }) => fresh,
	},
	{
		name: 'a file only main brought in common, an unreadable table, seen from the older lot -> still clean, no reason',
		policy: SCHEMA_2_POLICY,
		lotSeen: ({ older }) => older,
	},
]

describe(
	'the hot entries when main drifted between two lots',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		for (const each of DRIFT_CASES) {
			it(each.name, () => {
				const { workspace, older, fresh } = driftWorkspaceOf()
				writeFileSync(join(workspace.repository, '.git', POLICY_FILE_NAME), each.policy)
				const lot = each.lotSeen({ older, fresh })

				expect(pairSummaryOf(pairLineOf({ lotFolder: lot.lotFolder }))).toEqual(DRIFT_ONLY)
			})
		}

		it("main's ref gone, so git cannot tell a side's own work -> the pair keeps the whole shared list as hot entries", () => {
			const workspace = createForecastWorkspace()
			const first = startForecastLot({ workspace, feature: 'lot-a' })
			const second = startForecastLot({ workspace, feature: 'lot-b' })
			workInLot({ lot: first, files: { 'src/shared.ts': SHARED_LINE1_A } })
			workInLot({ lot: second, files: { 'src/shared.ts': SHARED_LINE10_B }, commit: true })
			writeFileSync(join(workspace.repository, '.git', POLICY_FILE_NAME), SHARED_POLICY)
			git({ root: workspace.repository, args: ['update-ref', '-d', 'refs/remotes/origin/main'] })

			expect(pairSummaryOf(pairLineOf({ lotFolder: first.lotFolder }))).toMatchObject({
				verdict: 'clean',
				hotKeys: ['hot'],
				hot: [SHARED_ENTRY],
			})
		})
	},
)
