/**
 * The order a station start follows (NXT-1 D1), judged on the walk's next alone: a running station first (an edit
 * station refuses every start, another refuses all but its own retry), a name outside the walk's stations not enforced,
 * a test re-entry of a brief step always allowed, then the walk's station with its step or round, the station that
 * repairs a check, nothing while a snapshot is next, and every other next not enforced. `implementer-strong` is the
 * walk's `implementer` on both sides. Then a strong run's end, placed by the walk as the implementer's.
 */
import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	station,
} from '../../../test/lot-station-workspace.ts'
import { setIdentityEffort, writeLotBrief } from '../../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { stationOrderRefusalOf, walkStationOf } from './station-order.ts'
import { readStationNext } from './station-records.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type {
	LotStatusCheckName,
	LotStatusStation,
	LotStatusStationKind,
} from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationOrderRefusal } from './station-order.types.ts'

/** A row as an each-case: its whole name as the title (vitest cuts a long `$name` field), then the row. */
function titled<Case extends { name: string }>(row: Case): [string, Case] {
	return [row.name, row]
}

/** A walk's next of `kind`; the fields it names, the others null. */
function nextOf(params: {
	kind: LotStatusStationKind
	station?: string
	check?: LotStatusCheckName
	step?: number
	round?: number
}): LotStatusStation {
	return {
		kind: params.kind,
		station: params.station ?? null,
		check: params.check ?? null,
		step: params.step ?? null,
		round: params.round ?? null,
		why: 'the why',
		unplaced: 0,
		noEnd: [],
	}
}

/** The walk's next for each brief step (`null`: done), as `stationOrderRefusalOf` reads it to admit a later start. */
type StepNexts = ReadonlyMap<number, LotStatusStation | null>

type Start = {
	station: string
	step?: number
	round?: number
	stepNexts?: StepNexts
}

/** One start against one next: the refusal expected (the walk's next it names), none when allowed. */
type Row = {
	name: string
	next: LotStatusStation | null
	steps: number
	start: Start
	expected: StationOrderRefusal | undefined
}

/** One walk's next and the starts it allows and refuses; `label` names it (and its design row). */
type Group = {
	label: string
	next: LotStatusStation | null
	steps?: number
	/** The walk's next of each brief step, merged into every start of the group. */
	stepNexts?: StepNexts
	allowed: Start[]
	refused: Start[]
}

/** The words of a start, as a row names it. */
function startText(start: Start): string {
	const at =
		start.step !== undefined
			? ` step ${start.step}`
			: start.round !== undefined
				? ` round ${start.round}`
				: ''
	return `${start.station}${at}`
}

/** The rows of a group: one per start, allowed then refused. */
function rowsOf(group: Group): Row[] {
	return [
		...group.allowed.map((start) => ({ start, refused: false })),
		...group.refused.map((start) => ({ start, refused: true })),
	].map(function rowOf({ start, refused }) {
		return {
			name: `${group.label}, start ${startText(start)} -> ${refused ? 'refused' : 'allowed'}`,
			next: group.next,
			steps: group.steps ?? 1,
			start: { ...start, ...(group.stepNexts === undefined ? {} : { stepNexts: group.stepNexts }) },
			expected: refused && group.next !== null ? { next: group.next } : undefined,
		}
	})
}

const IMPLEMENTER_1 = { station: 'implementer', step: 1 }
const TEST_WRITER_1 = { station: 'test-writer', step: 1 }
const TEST_REVIEWER_1 = { station: 'test-reviewer', step: 1 }
const REVIEWER_1 = { station: 'reviewer', round: 1 }
const INDEPENDENT = { station: 'independent-reviewer' }
const FIXER = { station: 'fixer' }

/** The walk's step-level `tdd-green` check of `step`. */
const GREEN_STEP_1 = nextOf({ kind: 'check', check: 'tdd-green', step: 1 })
const GREEN_STEP_2 = nextOf({ kind: 'check', check: 'tdd-green', step: 2 })
const IMPLEMENTER_STEP_2 = nextOf({ kind: 'station', station: 'implementer', step: 2 })
const IMPLEMENTER_STEP_3 = nextOf({ kind: 'station', station: 'implementer', step: 3 })

const GROUPS: Group[] = [
	{
		label: 'R21 rule 0: running implementer-strong step 1 (an edit station once mapped)',
		next: nextOf({ kind: 'running', station: 'implementer-strong', step: 1 }),
		allowed: [],
		refused: [IMPLEMENTER_1, TEST_WRITER_1, { station: 'eval-runner' }],
	},
	{
		label: 'rule 0: running fixer round 1',
		next: nextOf({ kind: 'running', station: 'fixer', round: 1 }),
		allowed: [],
		refused: [TEST_WRITER_1, { station: 'fixer', round: 1 }],
	},
	{
		label: 'R4: running test-reviewer step 1',
		next: nextOf({ kind: 'running', station: 'test-reviewer', step: 1 }),
		allowed: [TEST_REVIEWER_1],
		refused: [IMPLEMENTER_1, TEST_WRITER_1],
	},
	{
		label: 'R4: running reviewer round 1',
		next: nextOf({ kind: 'running', station: 'reviewer', round: 1 }),
		allowed: [REVIEWER_1],
		refused: [INDEPENDENT],
	},
	{
		label: 'rule 0: running searcher (a name outside the walk)',
		next: nextOf({ kind: 'running', station: 'searcher' }),
		allowed: [{ station: 'searcher' }],
		refused: [TEST_WRITER_1],
	},
	{
		label: 'R1/R2/R15/R18/R21: next test-reviewer step 1',
		next: nextOf({ kind: 'station', station: 'test-reviewer', step: 1 }),
		allowed: [
			TEST_REVIEWER_1,
			TEST_WRITER_1,
			{ station: 'eval-runner' },
			{ station: 'grader' },
			{ station: 'standard-reader' },
			{ station: 'a1-b2' },
		],
		refused: [
			IMPLEMENTER_1,
			{ station: 'implementer-strong', step: 1 },
			{ station: 'test-reviewer' },
			{ station: 'test-reviewer', step: 2 },
		],
	},
	{
		label: 'R21: next implementer step 1',
		next: nextOf({ kind: 'station', station: 'implementer', step: 1 }),
		allowed: [IMPLEMENTER_1, { station: 'implementer-strong', step: 1 }],
		refused: [{ station: 'implementer' }, TEST_REVIEWER_1],
	},
	{
		label: 'R16: next reviewer round 1 of a two-step brief',
		next: nextOf({ kind: 'station', station: 'reviewer', round: 1 }),
		steps: 2,
		allowed: [REVIEWER_1, { station: 'test-writer', step: 2 }],
		refused: [{ station: 'test-writer', step: 3 }, { station: 'reviewer', round: 2 }, INDEPENDENT],
	},
	{
		label: "next the independent review's fixer (no round)",
		next: nextOf({ kind: 'station', station: 'fixer' }),
		allowed: [FIXER],
		refused: [INDEPENDENT],
	},
	{
		label: 'R3/R14: next check tdd-red step 1',
		next: nextOf({ kind: 'check', check: 'tdd-red', step: 1 }),
		allowed: [TEST_WRITER_1],
		refused: [TEST_REVIEWER_1, IMPLEMENTER_1],
	},
	{
		label: 'R14: next check tdd-green-and-gate-fast step 1',
		next: nextOf({ kind: 'check', check: 'tdd-green-and-gate-fast', step: 1 }),
		allowed: [IMPLEMENTER_1, TEST_WRITER_1],
		refused: [TEST_REVIEWER_1, REVIEWER_1],
	},
	{
		label: 'R14: next check tdd-green step 1 of two (the step claim in events mode)',
		next: nextOf({ kind: 'check', check: 'tdd-green', step: 1 }),
		steps: 2,
		allowed: [IMPLEMENTER_1, TEST_WRITER_1],
		refused: [FIXER, { station: 'implementer' }, TEST_REVIEWER_1, REVIEWER_1],
	},
	{
		label:
			'A-14: next check tdd-green step 1 of two, the exit: a later step implementer (m above n) repairs it',
		next: GREEN_STEP_1,
		steps: 2,
		stepNexts: new Map([
			[1, GREEN_STEP_1],
			[2, IMPLEMENTER_STEP_2],
		]),
		allowed: [{ station: 'implementer', step: 2 }],
		refused: [],
	},
	{
		label: 'A-14: next check tdd-green step 2 of three, m above n allowed, m not above n as today',
		next: GREEN_STEP_2,
		steps: 3,
		stepNexts: new Map([
			[1, GREEN_STEP_2],
			[2, GREEN_STEP_2],
			[3, IMPLEMENTER_STEP_3],
		]),
		allowed: [
			{ station: 'implementer', step: 3 },
			{ station: 'implementer', step: 2 },
			{ station: 'test-writer', step: 2 },
		],
		refused: [
			IMPLEMENTER_1,
			{ station: 'implementer' },
			{ station: 'implementer', step: 4 },
			FIXER,
			{ station: 'fixer', round: 1 },
			TEST_REVIEWER_1,
		],
	},
	{
		label: 'A-14: next check tdd-red step 1 of two, the exit does not reach it',
		next: nextOf({ kind: 'check', check: 'tdd-red', step: 1 }),
		steps: 2,
		allowed: [TEST_WRITER_1],
		refused: [{ station: 'implementer', step: 2 }],
	},
	{
		label: 'A-14: next check tdd-green-and-gate-fast step 1 of two, the exit does not reach it',
		next: nextOf({ kind: 'check', check: 'tdd-green-and-gate-fast', step: 1 }),
		steps: 2,
		allowed: [IMPLEMENTER_1],
		refused: [{ station: 'implementer', step: 2 }],
	},
	{
		label:
			"R22: next check tdd-green of round 1, the round fixer's claim in events mode (two steps)",
		next: nextOf({ kind: 'check', check: 'tdd-green', round: 1 }),
		steps: 2,
		allowed: [{ station: 'fixer', round: 1 }, { station: 'implementer', step: 2 }, TEST_WRITER_1],
		refused: [{ station: 'implementer' }, { station: 'fixer', round: 2 }, FIXER, REVIEWER_1],
	},
	{
		label:
			"next check tdd-green with no step and no round, the independent fixer's claim in events mode",
		next: nextOf({ kind: 'check', check: 'tdd-green' }),
		allowed: [FIXER, IMPLEMENTER_1, TEST_WRITER_1],
		refused: [INDEPENDENT],
	},
	{
		label: 'R22: next a failed gate-fast of round 1 (two steps)',
		next: nextOf({ kind: 'check', check: 'gate-fast', round: 1 }),
		steps: 2,
		allowed: [{ station: 'fixer', round: 1 }, { station: 'implementer', step: 2 }, TEST_WRITER_1],
		refused: [{ station: 'implementer' }, REVIEWER_1],
	},
	...(['gate-full', 'gate-fast', 'contrib'] as const).map((check) => ({
		label: `R14: next the closing check ${check}`,
		next: nextOf({ kind: 'check', check }),
		allowed: [IMPLEMENTER_1, FIXER, TEST_WRITER_1],
		refused: [INDEPENDENT],
	})),
	{
		label: 'R17: next snapshot round 1',
		next: nextOf({ kind: 'snapshot', round: 1 }),
		allowed: [TEST_WRITER_1],
		refused: [INDEPENDENT, REVIEWER_1],
	},
	...(['question', 'answer', 'handover-write', 'land', 'none', 'unknown'] as const).map((kind) => ({
		label: `R5: next ${kind} (not enforced)`,
		next: nextOf({ kind }),
		allowed: [IMPLEMENTER_1],
		refused: [],
	})),
	{ label: 'R5: a simulated lot (no next)', next: null, allowed: [IMPLEMENTER_1], refused: [] },
]

describe('stationOrderRefusalOf: the start against the walk next (NXT-1 D1)', () => {
	it.each(GROUPS.flatMap(rowsOf).map(titled))('%s', (_title, { next, steps, start, expected }) => {
		expect(stationOrderRefusalOf({ next, steps, ...start })).toEqual(expected)
	})
})

describe('walkStationOf: the walk name of a station', () => {
	it.each(
		[
			{
				name: 'implementer-strong -> implementer',
				station: 'implementer-strong',
				walk: 'implementer',
			},
			{ name: 'implementer -> implementer', station: 'implementer', walk: 'implementer' },
			{ name: 'reviewer -> reviewer', station: 'reviewer', walk: 'reviewer' },
			{
				name: 'eval-runner -> eval-runner (a name outside the walk)',
				station: 'eval-runner',
				walk: 'eval-runner',
			},
		].map(titled),
	)('%s', (_title, { station, walk }) => {
		expect(walkStationOf(station)).toBe(walk)
	})
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The walk's next of the lot in `lotFolder`: its kind, station, check, step, round and why. */
function walkNextOf(lotFolder: string): unknown {
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) throw new Error(`no lot at ${lotFolder}`)
	const next = readStationNext({ lotFolder, input })?.next
	if (next === undefined) return undefined
	const { kind, station: name, check, step, round, why } = next
	return { kind, station: name, check, step, round, why }
}

/** A working lot of effort medium of `steps` steps, the walk recorded up to `station`, then `calls` run. */
function walkedLot(params: {
	station: string
	step?: number
	round?: number
	steps: number
	calls: string[][]
}): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: params.steps })
	recordWalkUpTo({ lot, station: params.station, step: params.step, round: params.round })
	for (const words of params.calls) station(lot, words)
	return lot
}

/** The run of the last `implementer-strong` start of the lot. */
function strongRunOf(lot: StationLot): string {
	const start = eventsOf(lot)
		.map((event) => event as unknown as { kind: string; station: string; run: string })
		.filter((event) => event.kind === 'station.start' && event.station === 'implementer-strong')
		.at(-1)
	if (start === undefined) throw new Error('no implementer-strong start')
	return start.run
}

const STRONG_STEP_1 = {
	station: 'implementer',
	step: 1,
	steps: 1,
	calls: [['start', 'implementer-strong', '--step', '1']],
}

describe('the walk of a strong run', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("R21: an implementer-strong run ended by its end line -> placed as the implementer's: the claim check is next", () => {
		const lot = walkedLot(STRONG_STEP_1)
		const ended = station(lot, ['end', 'implementer-strong', '--run', strongRunOf(lot)])

		expect({ exitCode: ended.exitCode, next: walkNextOf(lot.lotFolder) }).toEqual({
			exitCode: 0,
			next: {
				kind: 'check',
				station: null,
				check: 'tdd-green',
				step: 1,
				round: null,
				why: 'implementer step 1 ended, claim unchecked',
			},
		})
	})
})
