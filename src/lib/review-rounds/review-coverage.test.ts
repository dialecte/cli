/**
 * `reviewCoverageOf`, pure: the last reading of exactly the content asked decides, and a reading of another content,
 * or of none, never does.
 */
import { reviewCoverageOf } from './review-coverage.ts'

import { describe, expect, it } from 'vitest'

import type { Reading, ReviewCoverage } from './review-coverage.types.ts'

const CONTENT = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)

function reading(
	word: Reading['word'],
	by: string,
	content: string | undefined = CONTENT,
): Reading {
	return { content, word, by }
}

type Row = { name: string; readings: Reading[]; expected: Partial<ReviewCoverage> }

const ROWS: Row[] = [
	{
		name: 'an approve of the content covers it',
		readings: [reading('approve', 'one')],
		expected: { kind: 'covered', by: 'one' },
	},
	{
		name: 'a reading that asks fixes says so',
		readings: [reading('asks-fixes', 'one')],
		expected: { kind: 'asks-fixes', by: 'one' },
	},
	{
		name: 'the later asking for fixes beats the earlier approve',
		readings: [reading('approve', 'one'), reading('asks-fixes', 'two')],
		expected: { kind: 'asks-fixes', by: 'two' },
	},
	{
		name: 'the later approve beats the earlier asking for fixes',
		readings: [reading('asks-fixes', 'one'), reading('approve', 'two')],
		expected: { kind: 'covered', by: 'two' },
	},
	{
		name: 'an answered reading after an approve leaves the content uncovered',
		readings: [reading('approve', 'one'), reading('answered', 'two')],
		expected: { kind: 'uncovered', last: 'two' },
	},
	{
		name: 'a later approve of another content does not count',
		readings: [reading('asks-fixes', 'one'), reading('approve', 'two', OTHER)],
		expected: { kind: 'asks-fixes', by: 'one' },
	},
	{
		name: 'a later asking for fixes of another content does not count',
		readings: [reading('approve', 'one'), reading('asks-fixes', 'two', OTHER)],
		expected: { kind: 'covered', by: 'one' },
	},
	{
		name: 'an approve of another content only: uncovered',
		readings: [reading('approve', 'one', OTHER)],
		expected: { kind: 'uncovered' },
	},
	{ name: 'no reading: uncovered', readings: [], expected: { kind: 'uncovered', last: undefined } },
	{
		name: 'a reading that recorded no content covers nothing',
		readings: [{ content: undefined, word: 'approve', by: 'one' }],
		expected: { kind: 'uncovered' },
	},
]

describe('reviewCoverageOf', () => {
	it.each(ROWS.map((row) => [row.name, row] as const))('%s', (_name, { readings, expected }) => {
		expect(reviewCoverageOf({ readings, content: CONTENT })).toMatchObject(expected)
	})
})
