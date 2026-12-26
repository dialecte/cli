/** A record's id and stamp (E3): made from the clock and random bytes, sorted by the time. */
import { recordStampOf, ulidOf } from './ulid.ts'

import { describe, expect, it } from 'vitest'

const NOON = Date.UTC(2026, 11, 26, 12, 0, 0, 0)
const COUNTING = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
const FULL = new Uint8Array(10).fill(255)

describe('ulidOf', () => {
	it.each([
		{
			name: 'E1: the time and counting bytes → ten characters of time, sixteen of chance',
			time: NOON,
			random: COUNTING,
			id: '01MAS3HPG0000G40R40M30E209',
		},
		{
			name: 'E3: the same millisecond, other bytes → the same time part',
			time: NOON,
			random: FULL,
			id: '01MAS3HPG0ZZZZZZZZZZZZZZZZ',
		},
	])('$name', ({ time, random, id }) => {
		expect(ulidOf({ time, random })).toBe(id)
	})

	it('E3: a millisecond later, smaller bytes → sorts after both', () => {
		expect(
			[
				ulidOf({ time: NOON + 1, random: new Uint8Array(10) }),
				ulidOf({ time: NOON, random: FULL }),
				ulidOf({ time: NOON, random: COUNTING }),
			].sort(),
		).toEqual([
			'01MAS3HPG0000G40R40M30E209',
			'01MAS3HPG0ZZZZZZZZZZZZZZZZ',
			'01MAS3HPG10000000000000000',
		])
	})
})

describe('recordStampOf', () => {
	it('E1: a clock reading and random bytes → the id and the UTC time with milliseconds', () => {
		expect(recordStampOf({ at: new Date(NOON), random: COUNTING })).toEqual({
			id: '01MAS3HPG0000G40R40M30E209',
			writtenAt: '2026-12-26T12:00:00.000Z',
		})
	})
})
