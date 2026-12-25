/**
 * `lot station start implementer --step m` while the walk asks the step-level `tdd-green` of step n < m (STP-1 D7,
 * rows A-25a, A-25b, A-25d's verb case and A-25e): refused, exit 2, nothing written, while a step between is not done,
 * the line saying the start waits for step 2 and naming its implementer; admitted once step 2 is done. Three-step lots
 * whose walk is played as the lot's events, then the starts run through the verb.
 */
import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import { createStationLot, eventsOf, station } from '../../test/lot-station-workspace.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { Move } from '../../test/station-records-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A row as an each-case: its whole name as the title (vitest cuts a long `$name` field), then the row. */
function titled<Case extends { name: string }>(row: Case): [string, Case] {
	return [row.name, row]
}

/** The tests of `step` written, red proved, approved. */
function approved(step: number): Move[] {
	return [
		{ station: 'test-writer', step },
		{ check: 'tdd-red' },
		{ station: 'test-reviewer', step, verdict: 'approve' },
	]
}

/** The tests of `step` approved, implemented, and a passing whole green. */
function proven(step: number): Move[] {
	return [...approved(step), { station: 'implementer', step }, { check: 'tdd-green' }]
}

const IMPLEMENTER_2 = ['start', 'implementer', '--step', '2']
const IMPLEMENTER_3 = ['start', 'implementer', '--step', '3']

type Row = {
	name: string
	/** The walk played into the lot, the walk asking `check tdd-green step 1` after it. */
	moves: Move[]
	/** The calls run (and each accepted) before the start under test. */
	calls: string[][]
	words: string[]
	expected: (lot: StationLot) => Record<string, unknown>
}

/** A working three-step lot of effort medium, its walk played. */
function lotOf(moves: Move[]): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 3 })
	playMoves({ lot, moves })
	return lot
}

/** The call under test: its exit, its output and how many events it wrote. */
function actOf(params: { lot: StationLot; words: string[] }): Record<string, unknown> {
	const before = eventsOf(params.lot).length
	const result = station(params.lot, params.words)
	return {
		exitCode: result.exitCode,
		output: result.output,
		written: eventsOf(params.lot).length - before,
	}
}

/** Escapes `text` for a regular expression. */
function escaped(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The refusal of a later implementer over step 2: the check, its command, and the route through implementer step 2. */
function refusedForStepTwo(lot: StationLot): Record<string, unknown> {
	return {
		exitCode: 2,
		output: expect.stringMatching(
			new RegExp(
				`^lot station: refused: ${escaped(lot.name)}'s next check is tdd-green \\(step 1\\): .*; run it first: dialecte tdd green; implementer --step 3 waits for step 2, not done yet: dialecte lot station ${escaped(lot.name)} start implementer --step 2$`,
			),
		),
		written: 0,
	}
}

function admitted(): Record<string, unknown> {
	return { exitCode: 0, written: 1 }
}

const REVISED_PATH = [...proven(1), ...approved(2), ...approved(3), ...approved(1)]
const CLAIM_PATH = [
	...approved(1),
	...approved(2),
	...approved(3),
	{ station: 'implementer', step: 1 },
	{ check: 'tdd-green', exit: 1 },
]
const CLOSED_WINDOW = [
	...proven(1),
	...approved(2),
	...approved(3),
	{ station: 'implementer', step: 2 },
	{ check: 'tdd-green', exit: 1 },
	...approved(1),
]

const REFUSED_ROWS: readonly Row[] = Object.freeze([
	{
		name: 'A-25a: step 1 revised, steps 2 and 3 approved never implemented, start implementer --step 3 -> refused, implementer --step 3 waits for step 2, nothing written',
		moves: REVISED_PATH,
		calls: [],
		words: IMPLEMENTER_3,
		expected: refusedForStepTwo,
	},
	{
		name: 'A-25b: steps 1-3 approved, implementer step 1 ended, a failed whole green, start implementer --step 3 -> refused, implementer --step 3 waits for step 2, nothing written',
		moves: CLAIM_PATH,
		calls: [],
		words: IMPLEMENTER_3,
		expected: refusedForStepTwo,
	},
	{
		name: 'A-25e: step 2 implemented but its green failed, then step 1 revised, start implementer --step 3 -> refused, implementer --step 3 waits for step 2, nothing written',
		moves: CLOSED_WINDOW,
		calls: [],
		words: IMPLEMENTER_3,
		expected: refusedForStepTwo,
	},
])

const ADMITTED_ROWS: readonly Row[] = Object.freeze([
	{
		name: 'A-25a: after the refusal, start implementer --step 2 -> accepted',
		moves: REVISED_PATH,
		calls: [IMPLEMENTER_3],
		words: IMPLEMENTER_2,
		expected: admitted,
	},
	{
		name: 'A-25e: after the refusal, start implementer --step 2 -> accepted',
		moves: CLOSED_WINDOW,
		calls: [IMPLEMENTER_3],
		words: IMPLEMENTER_2,
		expected: admitted,
	},
	{
		name: 'A-25d: implementer step 2 started and ended after A-25a, the walk asks check tdd-green step 2, start implementer --step 3 -> accepted',
		moves: REVISED_PATH,
		calls: [IMPLEMENTER_2, ['end', 'implementer', '--run', RUN_TOKEN]],
		words: IMPLEMENTER_3,
		expected: admitted,
	},
])

describe(
	'lot station start: a later step implementer over a step not done is refused (STP-1 D6)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(REFUSED_ROWS.map(titled))('%s', (_title, row) => {
			const lot = lotOf(row.moves)

			expect(actOf({ lot, words: row.words })).toEqual(row.expected(lot))
		})
	},
)

describe(
	'lot station start: the next implementer, and a later one over done steps, is accepted (STP-1 D6)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ADMITTED_ROWS.map(titled))('%s', (_title, row) => {
			const lot = lotOf(row.moves)
			for (const words of row.calls) station(lot, words)

			expect(actOf({ lot, words: row.words })).toMatchObject(row.expected(lot))
		})
	},
)
