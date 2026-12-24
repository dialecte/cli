import { lotOfFixture, recordsOf } from '../../../test/lot-records-fixture.ts'
import { appendRawEventLines } from '../../../test/lot-report-workspace.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { nextStation } from './next-station.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotRecordsFixture } from '../../../test/lot-records-fixture.types.ts'
import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type { Move } from '../../../test/station-records-workspace.types.ts'
/**
 * `nextStation` on a lot whose events hold a judging end without an own word of its station (END-1, D3): a reviewer
 * round that ended without `approve` or `fix-then-repass` is passed and the loop takes the next round by its rules,
 * a test review or an independent review without its word is named again, and nothing is read as approved. The lots
 * are whole lot folders (`test/fixtures/lot-records/`, copied from real lots and trimmed to the fields the readers
 * read) or are built with the workspace helpers; every case reads the records of the folder and asserts the whole
 * `LotStatusStation`, its `why` written out. The pins at the end pass at the base: they keep the reads END-1 leaves alone.
 */
import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords } from './next-station.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Effort = 'low' | 'medium' | 'high'

/** What a row expects of the walk: the fields it names, the rest as a closed answer holds them. */
const BASE_EXPECTED: LotStatusStation = {
	kind: 'none',
	station: null,
	check: null,
	step: null,
	round: null,
	why: '',
	unplaced: 0,
	noEnd: [],
}

/** The first closing row of the hand-over flow after an approved review: no full gate after the last edit. */
const FULL_GATE_NEXT: Partial<LotStatusStation> = {
	kind: 'check',
	check: 'gate-full',
	why: 'review approved, no full gate after the last edit',
}

type FixtureRow = {
	title: string
	fixture: LotRecordsFixture
	effort: Effort
	/** The rounds are what is pinned: the step rows depend on claim rules another lot rewrites, so none is walked. */
	roundsOnly: boolean
	expected: Partial<LotStatusStation>
}

const FIXTURE_ROWS: FixtureRow[] = [
	{
		title:
			'E-R1: a reviewer back stored on round 1, round 2 approved (a real lot) -> the rounds pass, the closing row next',
		fixture: 'reviewer-back-then-next-round',
		effort: 'high',
		roundsOnly: true,
		expected: FULL_GATE_NEXT,
	},
	{
		title:
			'E-R2: a reviewer back stored on round 1, its fixer unread, round 2 approved (a real lot) -> the rounds pass, the closing row next',
		fixture: 'reviewer-back-fixer-then-next-round',
		effort: 'medium',
		roundsOnly: true,
		expected: FULL_GATE_NEXT,
	},
	{
		title:
			'E-R5: a test review stored without a verdict after the red (a real lot) -> the test-reviewer again for that step',
		fixture: 'test-review-without-verdict',
		effort: 'high',
		roundsOnly: false,
		expected: {
			kind: 'station',
			station: 'test-reviewer',
			step: 1,
			why: 'test-reviewer step 1 ended without a verdict: run it again',
		},
	},
]

type BuiltRow = {
	title: string
	effort: Effort
	moves: Move[]
	/** Raw lines appended to the lot's events after the story. */
	rawLines?: string[]
	expected: Partial<LotStatusStation>
}

const SNAPSHOT_1: Move = { snapshot: 1 }

const BUILT_ROWS: BuiltRow[] = [
	{
		title:
			'E-R3: a reviewer end of round 1 with back and no later snapshot -> the snapshot of round 2, round 1 passed',
		effort: 'medium',
		moves: [SNAPSHOT_1, { station: 'reviewer', round: 1, verdict: 'back' }],
		expected: {
			kind: 'snapshot',
			round: 2,
			why: 'reviewer round 1 ended with back: round 2 reviews the tree',
		},
	},
	{
		title:
			'E-R3: a reviewer end of round 1 with no verdict and no later snapshot -> the snapshot of round 2, round 1 passed',
		effort: 'medium',
		moves: [SNAPSHOT_1, { station: 'reviewer', round: 1 }],
		expected: {
			kind: 'snapshot',
			round: 2,
			why: 'reviewer round 1 ended without a verdict: round 2 reviews the tree',
		},
	},
	{
		title:
			'E-R4: a reviewer end with back on the last round of the cap (effort low: 1) -> the cap question for round 2',
		effort: 'low',
		moves: [SNAPSHOT_1, { station: 'reviewer', round: 1, verdict: 'back' }],
		expected: { kind: 'question', round: 2, why: 'round cap 1 reached' },
	},
	{
		title:
			'E-R3: a reviewer end of round 1 with back, round 2 snapshot taken -> the reviewer of round 2',
		effort: 'medium',
		moves: [SNAPSHOT_1, { station: 'reviewer', round: 1, verdict: 'back' }, { snapshot: 2 }],
		expected: {
			kind: 'station',
			station: 'reviewer',
			round: 2,
			why: 'round 2 snapshot, not reviewed',
		},
	},
	{
		title:
			'E-R5: an independent review stored without a verdict after the full gate -> the independent review again',
		effort: 'medium',
		moves: [
			SNAPSHOT_1,
			{ station: 'reviewer', round: 1, verdict: 'approve' },
			{ check: 'gate-full' },
			{ station: 'independent-reviewer' },
		],
		expected: {
			kind: 'station',
			station: 'independent-reviewer',
			why: 'independent-reviewer ended without a verdict: run it again',
		},
	},
	{
		title:
			'E-R5: an independent review stored with back after the full gate -> the independent review again',
		effort: 'medium',
		moves: [
			SNAPSHOT_1,
			{ station: 'reviewer', round: 1, verdict: 'approve' },
			{ check: 'gate-full' },
			{ station: 'independent-reviewer', verdict: 'back' },
		],
		expected: {
			kind: 'station',
			station: 'independent-reviewer',
			why: 'independent-reviewer ended with back: run it again',
		},
	},
	// pins: what END-1 leaves as it is
	{
		title:
			'pin E-5: a reviewer end of round 1 with exit 1 and no word -> the reviewer again (an exit, not a word)',
		effort: 'medium',
		moves: [SNAPSHOT_1, { station: 'reviewer', round: 1, exit: 1 }],
		expected: {
			kind: 'station',
			station: 'reviewer',
			round: 1,
			why: 'reviewer again: exit 1',
		},
	},
	{
		title:
			'pin: an unreadable line among the events is skipped -> the answer of the readable ones (round 1 approved, closing row)',
		effort: 'medium',
		moves: [SNAPSHOT_1, { station: 'reviewer', round: 1, verdict: 'approve' }],
		rawLines: ['{ this line is not an event'],
		expected: FULL_GATE_NEXT,
	},
	{
		title:
			'pin: a fixer end of round 1 with answered (not disagreed) -> read as fixed: the fast gate of its claim next',
		effort: 'medium',
		moves: [
			SNAPSHOT_1,
			{ station: 'reviewer', round: 1, verdict: 'fix-then-repass' },
			{ station: 'fixer', round: 1, verdict: 'answered' },
		],
		expected: {
			kind: 'check',
			check: 'gate-fast',
			round: 1,
			why: 'fixer round 1 ended, claim unchecked',
		},
	},
]

/** The records of a lot, the step rows walked or not. */
function walkOf(params: { records: StationRecords; roundsOnly: boolean }): LotStatusStation {
	const { records, roundsOnly } = params
	return nextStation(roundsOnly ? { ...records, steps: 0 } : records)
}

/** A lot of the case's moves, one step, in the effort asked for. */
function builtLotOf(row: BuiltRow): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: row.effort })
	writeLotBrief({ lot, stepCount: 1 })
	playMoves({ lot, moves: row.moves })
	if (row.rawLines) appendRawEventLines({ lot, lines: row.rawLines })
	return lot
}

describe('nextStation - a stored end without an own word', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of FIXTURE_ROWS)
		it(row.title, () => {
			const lot = lotOfFixture({ fixture: row.fixture, effort: row.effort })

			expect(walkOf({ records: recordsOf({ lot }), roundsOnly: row.roundsOnly })).toEqual({
				...BASE_EXPECTED,
				...row.expected,
			})
		})

	for (const row of BUILT_ROWS)
		it(row.title, () => {
			const lot = builtLotOf(row)

			expect(walkOf({ records: recordsOf({ lot }), roundsOnly: true })).toEqual({
				...BASE_EXPECTED,
				...row.expected,
			})
		})
})

/** The steps of a one-step lot walked in full: a stored implementer word and a rerun test review. */
type StepRow = {
	title: string
	moves: Move[]
	expected: Partial<LotStatusStation>
}

/** A writer's end, its proved red, then the test review of step 1 approved, all on one state of the tree. */
const RED_AND_APPROVED_TESTS: Move[] = [
	{ station: 'test-writer', step: 1, stateHash: 'a'.repeat(64) },
	{ check: 'tdd-red', stateHash: 'a'.repeat(64) },
	{ station: 'test-reviewer', step: 1, verdict: 'approve', stateHash: 'a'.repeat(64) },
]

const STEP_ROWS: StepRow[] = [
	{
		title:
			'pin: an implementer end of step 1 with fixed (a word the walk never reads) -> read as done: its claim is checked next',
		moves: [
			...RED_AND_APPROVED_TESTS,
			{ station: 'implementer', step: 1, verdict: 'fixed', stateHash: 'b'.repeat(64) },
		],
		expected: {
			kind: 'check',
			check: 'tdd-green-and-gate-fast',
			step: 1,
			why: 'implementer step 1 ended, claim unchecked',
		},
	},
]

describe(
	'nextStation - the stored words the walk reads as done',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		for (const row of STEP_ROWS)
			it(row.title, () => {
				const lot = createStationLot()
				setIdentityEffort({ lot, level: 'medium' })
				writeLotBrief({ lot, stepCount: 1 })
				playMoves({ lot, moves: row.moves })

				expect(nextStation(recordsOf({ lot }))).toEqual({ ...BASE_EXPECTED, ...row.expected })
			})
	},
)
