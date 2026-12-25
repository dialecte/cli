/**
 * A later step's start is the one the walk would name (STP-1 D7, row A-28): while the walk asks the step-level
 * `tdd-green` of step n, a step station at a brief step m > n is admitted only when it is the station the walk names for
 * the waiting step w (the lowest step above n the walk does not read as done), or the implementer of a done step below
 * w. Otherwise the refusal carries `waiting`, the walk's next for w. `stepNexts` omitted means no step was read.
 */
import { stationOrderRefusalOf } from './station-order.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'

/** A row as an each-case: its whole name as the title (vitest cuts a long `$name` field), then the row. */
function titled<Case extends { name: string }>(row: Case): [string, Case] {
	return [row.name, row]
}

/** The walk's step-level `tdd-green` check of `step`. */
function greenOf(step: number): LotStatusStation {
	return {
		kind: 'check',
		station: null,
		check: 'tdd-green',
		step,
		round: null,
		why: 'the why',
		unplaced: 0,
		noEnd: [],
	}
}

/** The walk's station `station` of `step`. */
function stationOf(params: { station: string; step: number }): LotStatusStation {
	return {
		kind: 'station',
		station: params.station,
		check: null,
		step: params.step,
		round: null,
		why: 'the why',
		unplaced: 0,
		noEnd: [],
	}
}

/** The implementer row of `step`. */
function implementerOf(step: number): LotStatusStation {
	return stationOf({ station: 'implementer', step })
}

/** The test review row of `step`. */
function reviewerOf(step: number): LotStatusStation {
	return stationOf({ station: 'test-reviewer', step })
}

/** The test writer row of `step`. */
function writerOf(step: number): LotStatusStation {
	return stationOf({ station: 'test-writer', step })
}

/** The walk's next of each brief step (`null`: done). */
function stepNextsOf(
	entries: [number, LotStatusStation | null][],
): ReadonlyMap<number, LotStatusStation | null> {
	return new Map(entries)
}

const GREEN_1 = greenOf(1)
const GREEN_2 = greenOf(2)

type Refusal = { next: LotStatusStation; waiting?: LotStatusStation } | undefined

type Row = {
	name: string
	/** The walk's next the start is judged against. */
	next: LotStatusStation
	steps: number
	/** The walk's next of each brief step; omitted: no step was read. */
	given: { stepNexts?: ReadonlyMap<number, LotStatusStation | null> }
	station: string
	step: number
	expected: Refusal
}

const REFUSED_ROWS: readonly Row[] = Object.freeze([
	{
		name: 'A-28 (1): next tdd-green step 1, 3 steps, no step read, start implementer --step 3 -> refused, no waiting step named',
		next: GREEN_1,
		steps: 3,
		given: {},
		station: 'implementer',
		step: 3,
		expected: { next: GREEN_1 },
	},
	{
		name: 'A-28 (2): next tdd-green step 1, 3 steps, step 2 not implemented, start implementer --step 3 -> refused, waiting for implementer step 2',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, implementerOf(2)],
				[3, implementerOf(3)],
			]),
		},
		station: 'implementer',
		step: 3,
		expected: { next: GREEN_1, waiting: implementerOf(2) },
	},
	{
		name: 'A-28 (3): next tdd-green step 1, 4 steps, step 2 done and step 3 not implemented, start implementer --step 4 -> refused, waiting for implementer step 3',
		next: GREEN_1,
		steps: 4,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, null],
				[3, implementerOf(3)],
				[4, implementerOf(4)],
			]),
		},
		station: 'implementer',
		step: 4,
		expected: { next: GREEN_1, waiting: implementerOf(3) },
	},
	{
		name: 'A-28 (4a): next tdd-green step 1, 3 steps, step 2 tests not reviewed, start implementer --step 2 -> refused, waiting for test-reviewer step 2',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, reviewerOf(2)],
				[3, implementerOf(3)],
			]),
		},
		station: 'implementer',
		step: 2,
		expected: { next: GREEN_1, waiting: reviewerOf(2) },
	},
	{
		name: 'A-28 (4b): next tdd-green step 1, 3 steps, step 2 tests not reviewed, start implementer --step 3 -> refused, waiting for test-reviewer step 2',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, reviewerOf(2)],
				[3, implementerOf(3)],
			]),
		},
		station: 'implementer',
		step: 3,
		expected: { next: GREEN_1, waiting: reviewerOf(2) },
	},
	{
		name: 'A-28 (4c): next tdd-green step 1, 3 steps, step 2 tests not reviewed, start test-reviewer --step 3 -> refused, waiting for test-reviewer step 2',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, reviewerOf(2)],
				[3, implementerOf(3)],
			]),
		},
		station: 'test-reviewer',
		step: 3,
		expected: { next: GREEN_1, waiting: reviewerOf(2) },
	},
	{
		name: 'A-28 (6): next tdd-green step 2, 4 steps, step 3 has no test, start implementer --step 3 -> refused, waiting for test-writer step 3',
		next: GREEN_2,
		steps: 4,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_2],
				[2, GREEN_2],
				[3, writerOf(3)],
				[4, implementerOf(4)],
			]),
		},
		station: 'implementer',
		step: 3,
		expected: { next: GREEN_2, waiting: writerOf(3) },
	},
	{
		name: 'A-28 (9): next tdd-green step 1, 3 steps, step 2 revised and its green not run, start implementer --step 2 -> refused, waiting for the green of step 2',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, GREEN_2],
				[3, implementerOf(3)],
			]),
		},
		station: 'implementer',
		step: 2,
		expected: { next: GREEN_1, waiting: GREEN_2 },
	},
	{
		name: 'A-28 (10): next tdd-green step 1, 3 steps, step 2 done and step 3 implementer next, start test-reviewer --step 3 -> refused, waiting for implementer step 3',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, null],
				[3, implementerOf(3)],
			]),
		},
		station: 'test-reviewer',
		step: 3,
		expected: { next: GREEN_1, waiting: implementerOf(3) },
	},
])

const ADMITTED_ROWS: readonly Row[] = Object.freeze([
	{
		name: 'A-28 (5): next tdd-green step 1, 3 steps, step 2 tests not reviewed, start test-reviewer --step 2 -> admitted, the station the walk names for the waiting step',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, reviewerOf(2)],
				[3, implementerOf(3)],
			]),
		},
		station: 'test-reviewer',
		step: 2,
		expected: undefined,
	},
	{
		name: 'A-28 (7): next tdd-green step 1, 3 steps, step 2 done, step 3 implementer next, start implementer --step 3 -> admitted, the waiting step is step 3 itself',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, null],
				[3, implementerOf(3)],
			]),
		},
		station: 'implementer',
		step: 3,
		expected: undefined,
	},
	{
		name: 'A-28 (8): next tdd-green step 1, 3 steps, steps 2 and 3 done, start implementer --step 3 -> admitted, a done later step holds its claim',
		next: GREEN_1,
		steps: 3,
		given: {
			stepNexts: stepNextsOf([
				[1, GREEN_1],
				[2, null],
				[3, null],
			]),
		},
		station: 'implementer',
		step: 3,
		expected: undefined,
	},
])

describe('stationOrderRefusalOf: a later step start is the one the walk names for the waiting step (STP-1 D7)', () => {
	it.each(REFUSED_ROWS.map(titled))('%s', (_title, row) => {
		const refusal = stationOrderRefusalOf({
			next: row.next,
			steps: row.steps,
			station: row.station,
			step: row.step,
			...row.given,
		})

		expect(refusal).toEqual(row.expected)
	})

	it.each(ADMITTED_ROWS.map(titled))('%s', (_title, row) => {
		const refusal = stationOrderRefusalOf({
			next: row.next,
			steps: row.steps,
			station: row.station,
			step: row.step,
			...row.given,
		})

		expect(refusal).toEqual(row.expected)
	})
})
