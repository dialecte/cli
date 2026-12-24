/**
 * `nextStation`, the closing rows of a CI-first lot (CG-SK design, section 3): after the independent fix, a passing
 * `gate --fast` and an independent review, both after the last edit and in either order, then `lot land`; never the
 * full gate, never contrib, never the hand-over. Every case asserts the whole `LotStatusStation`; the `why` lines are
 * written out, never read from the constants. The hand-over flow's rows stay in `next-station.test.ts`.
 */
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type {
	CheckName,
	StationRecords,
	StationVerdict,
	TimelineEntry,
} from './next-station.types.ts'

type Case = {
	name: string
	records: Partial<StationRecords>
	expected: Partial<LotStatusStation>
}

const START_AT = '2026-11-12T10:00:00.000Z'

const BASE_RECORDS: StationRecords = {
	state: 'working',
	openQuestion: null,
	steps: 1,
	effort: 'high',
	flow: 'ci-first',
	producer: true,
	registered: false,
	checks: 'events',
	worktreeRecords: false,
	beyondCap: [],
	timeline: [],
}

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

const NO_REVIEW = 'no independent review after the last edit'
const LAND_WHY = 'review approved: land the lot'

let runCounter = 0

function nextRun(): string {
	runCounter += 1

	return `run-${runCounter}`
}

/** A station's start and end, as the reader pairs them (a fresh run id each time). */
function ended(params: {
	station: string
	step?: number
	round?: number
	verdict?: StationVerdict
}): TimelineEntry[] {
	const { station, step, round, verdict } = params
	const run = nextRun()
	const position = {
		...(step === undefined ? {} : { step }),
		...(round === undefined ? {} : { round }),
	}

	return [
		{ kind: 'station.start', run, station, ...position, at: START_AT },
		{
			kind: 'station.end',
			run,
			station,
			...position,
			...(verdict === undefined ? {} : { verdict }),
		},
	]
}

function checked(params: {
	check: CheckName
	passed?: boolean
	throwaway?: boolean
}): TimelineEntry {
	return {
		kind: 'check',
		check: params.check,
		passed: params.passed ?? true,
		throwaway: params.throwaway ?? false,
	}
}

function snapshot(round: number): TimelineEntry {
	return { kind: 'snapshot', round }
}

/** One step written, red, reviewed, implemented, green and fast-gated; its last edit is the implementer's. */
function stepDone(): TimelineEntry[] {
	return [
		...ended({ station: 'test-writer', step: 1 }),
		checked({ check: 'tdd-red' }),
		...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
		...ended({ station: 'implementer', step: 1 }),
		checked({ check: 'tdd-green' }),
		checked({ check: 'gate-fast' }),
	]
}

/** Round 1 approved: the fast gate of the step stands after the last edit (the implementer's). */
function reviewApproved(): TimelineEntry[] {
	return [
		...stepDone(),
		snapshot(1),
		...ended({ station: 'reviewer', round: 1, verdict: 'approve' }),
	]
}

/** Round 1 approved, then a fixer of that round ends: a later edit, no fast gate after it. */
function lateEdit(): TimelineEntry[] {
	return [...reviewApproved(), ...ended({ station: 'fixer', round: 1, verdict: 'fixed' })]
}

function independent(verdict?: StationVerdict): TimelineEntry[] {
	return ended({ station: 'independent-reviewer', verdict })
}

function fast(): TimelineEntry {
	return checked({ check: 'gate-fast' })
}

const LAND: Partial<LotStatusStation> = { kind: 'land', why: LAND_WHY }

const ASK_REVIEW: Partial<LotStatusStation> = {
	kind: 'station',
	station: 'independent-reviewer',
	why: NO_REVIEW,
}

const CASES: Case[] = [
	// Each missing piece, one at a time and both
	{
		name: 'the fast gate of the step stands after the last edit, no independent review: the independent review',
		records: { timeline: reviewApproved() },
		expected: ASK_REVIEW,
	},
	{
		name: 'W-4: no independent review after the last edit: the independent review, never the fast gate',
		records: { timeline: lateEdit() },
		expected: ASK_REVIEW,
	},
	{
		name: 'a fast gate after the last edit, no independent review: the independent review',
		records: { timeline: [...lateEdit(), fast()] },
		expected: ASK_REVIEW,
	},
	{
		name: 'W-4: an approving independent review after the last edit, no fast gate: land',
		records: { timeline: [...lateEdit(), ...independent('approve')] },
		expected: LAND,
	},

	// Both hold, in either order: land
	{
		name: 'the step gate stands, the independent review approved: land',
		records: { timeline: [...reviewApproved(), ...independent('approve')] },
		expected: LAND,
	},
	{
		name: 'fast gate, then the independent review approved: land',
		records: { timeline: [...lateEdit(), fast(), ...independent('approve')] },
		expected: LAND,
	},
	{
		name: 'the independent review approved, then the fast gate: land',
		records: { timeline: [...lateEdit(), ...independent('approve'), fast()] },
		expected: LAND,
	},
	{
		name: 'fast gate, review, fast gate again: land, nothing more asked',
		records: { timeline: [...lateEdit(), fast(), ...independent('approve'), fast()] },
		expected: LAND,
	},
	{
		name: 'not a producer: land as well',
		records: { producer: false, timeline: [...reviewApproved(), ...independent('approve')] },
		expected: LAND,
	},
	{
		name: 'a registry entry holds the lot folder: land, never the hand-over write',
		records: { registered: true, timeline: [...reviewApproved(), ...independent('approve')] },
		expected: LAND,
	},

	// Never the full gate, never contrib
	{
		name: 'a producer with a passing contrib check recorded: it is ignored, land',
		records: {
			producer: true,
			timeline: [...lateEdit(), fast(), checked({ check: 'contrib' }), ...independent('approve')],
		},
		expected: LAND,
	},
	{
		name: 'a failed full gate after the fast gate and the review: ignored, land',
		records: {
			timeline: [
				...lateEdit(),
				fast(),
				...independent('approve'),
				checked({ check: 'gate-full', passed: false }),
			],
		},
		expected: LAND,
	},
	{
		name: 'the fast gate recorded in the worktree records (checks records): land',
		records: {
			checks: 'records',
			worktreeRecords: true,
			timeline: [...lateEdit(), fast(), ...independent('approve')],
		},
		expected: LAND,
	},
	{
		name: 'W-18: records mode keeps the closing fast gate: an approving review after the last edit, no fast gate: the fast gate',
		records: {
			checks: 'records',
			worktreeRecords: true,
			timeline: [...lateEdit(), ...independent('approve')],
		},
		expected: {
			kind: 'check',
			check: 'gate-fast',
			why: 'review approved, no fast gate after the last edit',
		},
	},
	{
		name: 'a throwaway fast gate is not read: the approving review after the last edit, land',
		records: {
			timeline: [
				...lateEdit(),
				checked({ check: 'gate-fast', throwaway: true }),
				...independent('approve'),
			],
		},
		expected: LAND,
	},
	{
		name: 'a cli that records no steps: unknown, never land',
		records: { checks: 'none', timeline: lateEdit() },
		expected: { kind: 'unknown', why: "the worktree's cli records no steps" },
	},
	{
		name: 'an independent review that failed: the independent review again',
		records: { timeline: [...reviewApproved(), ...independent('failed')] },
		expected: {
			kind: 'station',
			station: 'independent-reviewer',
			why: 'independent-reviewer again: failed',
		},
	},
	{
		name: 'a full gate after the last edit is never the fast gate: the independent review',
		records: { timeline: [...lateEdit(), checked({ check: 'gate-full' })] },
		expected: ASK_REVIEW,
	},
	{
		name: 'a full gate and a review, no fast gate: land, never contrib',
		records: {
			timeline: [...lateEdit(), checked({ check: 'gate-full' }), ...independent('approve')],
		},
		expected: LAND,
	},
	{
		name: 'a full gate and a fast gate, no review: the independent review, never contrib',
		records: { timeline: [...lateEdit(), checked({ check: 'gate-full' }), fast()] },
		expected: ASK_REVIEW,
	},
	{
		name: 'a full gate recorded beside the fast gate and the review: land',
		records: {
			timeline: [...lateEdit(), fast(), checked({ check: 'gate-full' }), ...independent('approve')],
		},
		expected: LAND,
	},

	// What a later edit or a later failure takes back
	{
		name: 'a fast gate that passed, then a failed one: not read, the independent review',
		records: { timeline: [...lateEdit(), fast(), checked({ check: 'gate-fast', passed: false })] },
		expected: ASK_REVIEW,
	},
	{
		name: 'fast gate and review, then a failed fast gate: not read, land',
		records: {
			timeline: [
				...lateEdit(),
				fast(),
				...independent('approve'),
				checked({ check: 'gate-fast', passed: false }),
			],
		},
		expected: LAND,
	},
	{
		name: 'an independent review before the last edit does not count: a new review',
		records: {
			timeline: [
				...reviewApproved(),
				...independent('approve'),
				...ended({ station: 'fixer', round: 1, verdict: 'fixed' }),
			],
		},
		expected: ASK_REVIEW,
	},
	{
		name: 'the same, the fast gate green after the edit: the independent review again',
		records: {
			timeline: [
				...reviewApproved(),
				...independent('approve'),
				...ended({ station: 'fixer', round: 1, verdict: 'fixed' }),
				fast(),
			],
		},
		expected: ASK_REVIEW,
	},

	// The independent fix (row 16b, unchanged) and the review that follows it
	{
		name: 'row 16b: the independent review asks for a fix: its fixer, no round',
		records: { timeline: [...reviewApproved(), ...independent('fix-then-repass')] },
		expected: { kind: 'station', station: 'fixer', why: 'independent review: fix-then-repass' },
	},
	{
		name: 'row 16b, W-3: the independent fixer ended, no tdd green after it: tdd green alone',
		records: {
			timeline: [
				...reviewApproved(),
				...independent('fix-then-repass'),
				...ended({ station: 'fixer', verdict: 'fixed' }),
			],
		},
		expected: {
			kind: 'check',
			check: 'tdd-green',
			why: 'independent review fixer ended, claim unchecked',
		},
	},
	{
		name: 'row 16b, W-3: the independent fixer ended and a whole tdd green after it: a new independent review, never land',
		records: {
			timeline: [
				...reviewApproved(),
				...independent('fix-then-repass'),
				...ended({ station: 'fixer', verdict: 'fixed' }),
				checked({ check: 'tdd-green' }),
			],
		},
		expected: ASK_REVIEW,
	},
	{
		name: 'row 16b: the new independent review approves: land',
		records: {
			timeline: [
				...reviewApproved(),
				...independent('fix-then-repass'),
				...ended({ station: 'fixer', verdict: 'fixed' }),
				checked({ check: 'tdd-green' }),
				...independent('approve'),
			],
		},
		expected: LAND,
	},

	// A review the walk cannot read never reads as done
	{
		name: 'an independent-reviewer end with no verdict: the independent review again, never land',
		records: { timeline: [...reviewApproved(), ...independent()] },
		expected: {
			kind: 'station',
			station: 'independent-reviewer',
			why: 'independent-reviewer ended without a verdict: run it again',
		},
	},
	{
		name: 'an independent-reviewer end with an unexpected verdict (fixed): the independent review again, never land',
		records: { timeline: [...reviewApproved(), ...independent('fixed')] },
		expected: {
			kind: 'station',
			station: 'independent-reviewer',
			why: 'independent-reviewer ended with fixed: run it again',
		},
	},
]

describe('nextStation, CI-first closing', () => {
	for (const { name, records, expected } of CASES)
		it(name, () => {
			expect(nextStation({ ...BASE_RECORDS, ...records })).toEqual({
				...BASE_EXPECTED,
				...expected,
			})
		})
})
