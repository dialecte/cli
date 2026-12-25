/**
 * `nextStation` after a test revision of an implemented step at low effort (STP-1 D1, rows A-8, A-9, A-9b): there is
 * no test review, so the window starts at the later of the red's position and the test-writer's end, and the bound
 * is read from that one position. A passing whole green after it closes the step; a green recorded inside the
 * test-writer's run proves nothing; the green is asked instead.
 */
import { START_AT } from '../../../test/next-station-routes.constants.ts'
import { checked, ended } from '../../../test/next-station-routes.ts'
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords, TimelineEntry } from './next-station.types.ts'

type Row = {
	name: string
	records: Partial<StationRecords>
	expected: Partial<LotStatusStation>
}

const BASE_RECORDS: StationRecords = {
	state: 'working',
	openQuestion: null,
	steps: 1,
	effort: 'low',
	flow: 'ci-first',
	producer: true,
	registered: false,
	checks: 'events',
	worktreeRecords: false,
	beyondCap: [],
	timeline: [],
}

const RUN_STATE = 'state-of-the-run'

const GREEN_ASKED = {
	kind: 'check',
	check: 'tdd-green',
	step: 1,
	why: 'step 1: revised after implementation, a passing whole tdd green closes it',
} as const

const STEP_DONE = { kind: 'snapshot', round: 1, why: 'round 1 not snapshot' } as const

/** A row as an each-case: its whole name as the title, then the row. */
function titled(row: Row): [string, Row] {
	return [row.name, row]
}

/** Step 1 written, red, implemented and proven by a whole green (no review at low effort). */
function implemented(): TimelineEntry[] {
	return [
		...ended({ station: 'test-writer', step: 1 }),
		checked({ check: 'tdd-red' }),
		...ended({ station: 'implementer', step: 1 }),
		checked({ check: 'tdd-green' }),
	]
}

/** A test-writer run of step 1 with `within` between its start and its end, its end handing over `RUN_STATE`. */
function writerRunAround(within: TimelineEntry[]): TimelineEntry[] {
	const run = 'run-writer-with-state'
	return [
		{ kind: 'station.start', run, station: 'test-writer', step: 1, at: START_AT },
		...within,
		{ kind: 'station.end', run, station: 'test-writer', step: 1, stateHash: RUN_STATE },
	]
}

/** The revision run: a red on the state the run hands over, then a green on the same state, all inside the run. */
function revisionWithGreenInRun(): TimelineEntry[] {
	return writerRunAround([
		checked({ check: 'tdd-red', stateHash: RUN_STATE }),
		checked({ check: 'tdd-green', stateHash: RUN_STATE }),
	])
}

const ROWS: Row[] = [
	{
		name: 'A-8: low effort, a test-writer end then its red then a passing whole green after the red: the step is done',
		records: {
			timeline: [
				...implemented(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-red' }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: STEP_DONE,
	},
	{
		name: 'A-9: low effort, a green between the test-writer end and its red: not in the window, the green is asked',
		records: {
			timeline: [
				...implemented(),
				...ended({ station: 'test-writer', step: 1 }),
				checked({ check: 'tdd-green' }),
				checked({ check: 'tdd-red' }),
			],
		},
		expected: GREEN_ASKED,
	},
	{
		name: "A-9: low effort, a green inside the test-writer's run after an in-run red: no proof, the green is asked",
		records: { timeline: [...implemented(), ...revisionWithGreenInRun()] },
		expected: GREEN_ASKED,
	},
	{
		name: "A-9b: low effort, an in-run red then a passing whole green after the writer's end: the step is done",
		records: {
			timeline: [
				...implemented(),
				...writerRunAround([checked({ check: 'tdd-red', stateHash: RUN_STATE })]),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: STEP_DONE,
	},
]

describe('nextStation after a test revision of an implemented step at low effort', () => {
	it.each(ROWS.map(titled))('%s', (_title, { records, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, ...records })).toMatchObject(expected)
	})
})
