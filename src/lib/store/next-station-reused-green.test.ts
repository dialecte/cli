/**
 * `nextStation` on a review round's claim with no `tdd green` in its window: an earlier passed whole green of the same
 * state and key proves it, unless a red, or a green that did not pass, stands after that green.
 */
import { checked, ended } from '../../../test/next-station-routes.ts'
import { nextStation } from './next-station.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationRecords, StationVerdict, TimelineEntry } from './next-station.types.ts'

const BASE_RECORDS: StationRecords = {
	state: 'working',
	openQuestion: null,
	steps: 1,
	effort: 'high',
	flow: 'hand-over',
	producer: true,
	registered: false,
	checks: 'events',
	worktreeRecords: false,
	beyondCap: [],
	timeline: [],
}

const STATE = 'state-s'
const KEY = 'key-k'

type Green = Extract<TimelineEntry, { kind: 'check' }>

/** A passed whole green at state S under key K, `changes` over it. */
function green(changes: Partial<Green> = {}): TimelineEntry {
	return {
		kind: 'check',
		check: 'tdd-green',
		passed: true,
		throwaway: false,
		stateHash: STATE,
		judgedKey: KEY,
		...changes,
	}
}

/** A station's start and end, its end at state S under key K, `changes` over it. */
function worked(params: {
	station: string
	step?: number
	round?: number
	verdict?: StationVerdict
	changes?: { stateHash?: string; judgedKey?: string }
}): TimelineEntry[] {
	const { changes = { stateHash: STATE, judgedKey: KEY }, ...station } = params
	const [start, end] = ended(station)

	return [start, { ...end, ...changes } as TimelineEntry]
}

function fixer(changes?: { stateHash?: string; judgedKey?: string }): TimelineEntry[] {
	return worked({ station: 'fixer', round: 1, verdict: 'fixed', changes })
}

/** Step 1 proven at another state, round 1 snapshot taken and reviewed with a fix asked. */
function reviewed(): TimelineEntry[] {
	return [
		...ended({ station: 'test-writer', step: 1 }),
		checked({ check: 'tdd-red' }),
		...ended({ station: 'test-reviewer', step: 1, verdict: 'approve' }),
		...ended({ station: 'implementer', step: 1 }),
		checked({ check: 'tdd-green', stateHash: 'state-earlier' }),
		{ kind: 'snapshot', round: 1 },
		...ended({ station: 'reviewer', round: 1, verdict: 'fix-then-repass' }),
	]
}

/** Round 1's fixer disagrees, then `between`, then its adjudicator: the implementer's window is closed before G. */
function adjudicated(between: TimelineEntry[]): TimelineEntry[] {
	return [
		...reviewed(),
		...worked({ station: 'fixer', round: 1, verdict: 'disagreed' }),
		...between,
		...worked({ station: 'adjudicator', round: 1 }),
	]
}

/** G, then round 1's fixer whose own run holds a passed whole green at another state. */
function greenInsideFixerRun(): TimelineEntry[] {
	const [start, end] = fixer()

	return [...reviewed(), green(), start, green({ stateHash: 'state-other' }), end]
}

const PROVEN = { kind: 'snapshot', round: 2 } as const
const ASKED = { kind: 'check', check: 'tdd-green', round: 1 } as const

const NAMED_FAILED = green({ narrowed: true, passed: false })

type Row = {
	name: string
	timeline: TimelineEntry[]
	expected: Partial<LotStatusStation>
}

const ROWS: Row[] = [
	{
		name: 'T2: G, F → proven',
		timeline: [...reviewed(), green(), ...fixer()],
		expected: PROVEN,
	},
	{
		name: "T2: G, the round's adjudicator → proven",
		timeline: adjudicated([green()]),
		expected: PROVEN,
	},
	{
		name: "T3: G, an implementer's run that changed nothing → asked",
		timeline: [...reviewed(), green(), ...worked({ station: 'implementer', step: 1 })],
		expected: { kind: 'check', check: 'tdd-green', step: 1 },
	},
	{
		name: "T3b: G, the independent review's fixer that changed nothing → asked",
		timeline: [
			...reviewed().slice(0, -2),
			...ended({ station: 'reviewer', round: 1, verdict: 'approve' }),
			checked({ check: 'gate-full' }),
			checked({ check: 'contrib' }),
			...ended({ station: 'independent-reviewer', verdict: 'fix-then-repass' }),
			green(),
			...worked({ station: 'fixer', verdict: 'fixed' }),
		],
		expected: { kind: 'check', check: 'tdd-green', round: null },
	},
	{
		name: 'T11: a tdd red after G, before F → asked',
		timeline: [...reviewed(), green(), checked({ check: 'tdd-red' }), ...fixer()],
		expected: ASKED,
	},
	{
		name: 'T11b: G, F, then a tdd red → asked',
		timeline: [...reviewed(), green(), ...fixer(), checked({ check: 'tdd-red' })],
		expected: ASKED,
	},
	{
		name: 'T11: a throwaway red after G → proven',
		timeline: [...reviewed(), green(), checked({ check: 'tdd-red', throwaway: true }), ...fixer()],
		expected: PROVEN,
	},
	{
		name: 'T12: F carries another key → asked',
		timeline: [...reviewed(), green(), ...fixer({ stateHash: STATE, judgedKey: 'key-other' })],
		expected: ASKED,
	},
	{
		name: "T13: in the adjudicator's round, a later whole green at S fails after G → asked",
		timeline: adjudicated([green(), green({ passed: false })]),
		expected: ASKED,
	},
	{
		name: 'T14: a later named green fails before F → asked',
		timeline: [...reviewed(), green(), NAMED_FAILED, ...fixer()],
		expected: ASKED,
	},
	{
		name: 'T14b: G, F, then a named green that fails → asked',
		timeline: [...reviewed(), green(), ...fixer(), NAMED_FAILED],
		expected: ASKED,
	},
	{
		name: 'T17: F at another state → asked',
		timeline: [...reviewed(), green(), ...fixer({ stateHash: 'state-other', judgedKey: KEY })],
		expected: ASKED,
	},
	{
		name: "T18: in the adjudicator's round, the only green at S fails → asked",
		timeline: adjudicated([green({ passed: false })]),
		expected: ASKED,
	},
	{
		name: "T17: a passed whole green inside the fixer's own run at another state → asked",
		timeline: greenInsideFixerRun(),
		expected: ASKED,
	},
	{
		name: 'T17: G, a later passed whole green at another state, F at S → asked',
		timeline: [...reviewed(), green(), green({ stateHash: 'state-other' }), ...fixer()],
		expected: ASKED,
	},
	{
		name: 'T18: a throwaway failed green after G → proven',
		timeline: [...reviewed(), green(), green({ passed: false, throwaway: true }), ...fixer()],
		expected: PROVEN,
	},
	{
		name: 'T18: G is named only → asked',
		timeline: [...reviewed(), green({ narrowed: true }), ...fixer()],
		expected: ASKED,
	},
	{
		name: 'T18: G is a throwaway → asked',
		timeline: [...reviewed(), green({ throwaway: true }), ...fixer()],
		expected: ASKED,
	},
	{
		name: 'T19: no key on G → asked',
		timeline: [...reviewed(), green({ judgedKey: undefined }), ...fixer()],
		expected: ASKED,
	},
	{
		name: 'T19: no key on F → asked',
		timeline: [...reviewed(), green(), ...fixer({ stateHash: STATE })],
		expected: ASKED,
	},
	{
		name: 'T19: no state on G → asked',
		timeline: [...reviewed(), green({ stateHash: undefined }), ...fixer()],
		expected: ASKED,
	},
	{
		name: 'T19: no state on F → asked',
		timeline: [...reviewed(), green(), ...fixer({ judgedKey: KEY })],
		expected: ASKED,
	},
	{
		name: 'T21: a later named green passes → proven',
		timeline: [...reviewed(), green(), green({ narrowed: true }), ...fixer()],
		expected: PROVEN,
	},
]

/** Records mode: rounds 1 and 2 fixed and gated, round 3 fixed with no gate record after its fixer. */
function recordsModeRoundThree(): TimelineEntry[] {
	const rounds = [1, 2, 3].flatMap((round) => [
		{ kind: 'snapshot', round } as const,
		...ended({ station: 'reviewer', round, verdict: 'fix-then-repass' }),
		...(round === 3 ? [green()] : []),
		...worked({ station: 'fixer', round, verdict: 'fixed' }),
		...(round === 3 ? [] : [checked({ check: 'gate-fast' })]),
	])

	return [...reviewed().slice(0, -3), checked({ check: 'gate-fast' }), ...rounds]
}

describe('nextStation: a round claim keeps a whole green of the same state', () => {
	it.each(ROWS)('$name', ({ timeline, expected }) => {
		expect(nextStation({ ...BASE_RECORDS, timeline })).toMatchObject(expected)
	})

	it('records mode, a fixer end with no gate record after it → the fast gate is asked', () => {
		expect(
			nextStation({
				...BASE_RECORDS,
				checks: 'records',
				timeline: recordsModeRoundThree(),
			}),
		).toMatchObject({ kind: 'check', check: 'gate-fast', round: 3 })
	})
})
