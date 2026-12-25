import { LOT_DEFINITION } from '../command-map/definitions/lot.constants.ts'
import { STATION_WORDS } from './station-event.constants.ts'
import { verdictOptionOf, wordFaults, wordsLineOf } from './station-words.ts'

import { describe, expect, it } from 'vitest'

type Row = { words: readonly string[]; judges: boolean }

/** The one place the table is read as rows: the base holds plain word lists. */
function rowOfStation(params: { station: string }): Row {
	return (STATION_WORDS as Record<string, unknown>)[params.station] as Row
}

const W1_ROWS = [
	{
		station: 'test-writer',
		words: ['approve', 'fixed', 'answered', 'failed', 'limit'],
		judges: false,
	},
	{
		station: 'implementer',
		words: ['approve', 'fixed', 'answered', 'back', 'failed', 'limit'],
		judges: false,
	},
	{
		station: 'implementer-strong',
		words: ['approve', 'fixed', 'answered', 'back', 'failed', 'limit'],
		judges: false,
	},
	{ station: 'test-reviewer', words: ['approve', 'back', 'failed', 'limit'], judges: true },
	{ station: 'reviewer', words: ['approve', 'fix-then-repass', 'failed', 'limit'], judges: true },
	{
		station: 'independent-reviewer',
		words: ['approve', 'fix-then-repass', 'failed', 'limit'],
		judges: true,
	},
	{ station: 'fixer', words: ['fixed', 'disagreed', 'failed', 'limit'], judges: false },
	{ station: 'adjudicator', words: ['answered', 'failed', 'limit'], judges: false },
]

const END_LINES = [
	{ station: 'test-writer', words: 'approve|fixed|answered', option: '' },
	{ station: 'implementer', words: 'approve|fixed|answered|back', option: '' },
	{ station: 'implementer-strong', words: 'approve|fixed|answered|back', option: '' },
	{ station: 'test-reviewer', words: 'approve|back', option: ' --verdict <approve|back>' },
	{
		station: 'reviewer',
		words: 'approve|fix-then-repass',
		option: ' --verdict <approve|fix-then-repass>',
	},
	{
		station: 'independent-reviewer',
		words: 'approve|fix-then-repass',
		option: ' --verdict <approve|fix-then-repass>',
	},
	{ station: 'fixer', words: 'fixed|disagreed', option: '' },
	{ station: 'adjudicator', words: 'answered', option: '' },
]

const HELP_JUDGING_LINES = [
	{
		name: 'each judging station with its verdict words',
		text: "a judging station's names its words: test-reviewer --verdict <approve|back>, reviewer --verdict <approve|fix-then-repass>, independent-reviewer --verdict <approve|fix-then-repass>)",
	},
	{
		name: 'the judging stations an end without a word refuses',
		text: 'for a judging station (test-reviewer, reviewer, independent-reviewer) without a word',
	},
]

describe('W1 the station word table rows', () => {
	for (const row of W1_ROWS)
		it(`${row.station} -> judges ${row.judges}`, () => {
			expect(rowOfStation({ station: row.station })).toEqual({
				words: row.words,
				judges: row.judges,
			})
		})

	it('the table keeps its order', () => {
		expect(Object.keys(STATION_WORDS)).toEqual(W1_ROWS.map((row) => row.station))
	})
})

describe('W2 the lines printed from the rows stay as before', () => {
	for (const line of END_LINES)
		it(`${line.station} -> words line, end line option`, () => {
			expect({
				words: wordsLineOf({ station: line.station }),
				option: verdictOptionOf({ station: line.station }),
			}).toEqual({ words: line.words, option: line.option })
		})

	it('a word outside the row gives its fault', () => {
		expect(wordFaults({ station: 'test-reviewer', verdict: 'fixed', exit: 0 })).toEqual([
			'verdict fixed: not a test-reviewer word; test-reviewer ends with approve|back, or failed or limit to run it again',
		])
	})

	for (const line of HELP_JUDGING_LINES)
		it(`the help of lot names ${line.name}`, () => {
			expect(LOT_DEFINITION.entry.notes?.join('\n')).toContain(line.text)
		})
})
