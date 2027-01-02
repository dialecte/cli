/** The revised map: what a verdict of a run on the base records for a revised case with no covering entry. */
import { revisedVerdictFieldsOf } from './base-verdict-fields.ts'

import { describe, expect, it } from 'vitest'

import type { BaseRedVerdict } from './base-red.types.ts'
import type { BaseVerdictFields } from './base-verdict-fields.types.ts'

type Row = {
	row: string
	verdict: BaseRedVerdict
	atLotBase: boolean
	afterRed: boolean
	expected: BaseVerdictFields
}

describe('revisedVerdictFieldsOf', function () {
	it.each<Row>([
		{
			row: 'W1 passes at the lot base with no red: passes on the base too, marked, the overlay fields',
			verdict: {
				kind: 'passes',
				overlaid: ['src/add.types.ts'],
				overlaidAdditive: ['src/add.types.ts'],
			},
			atLotBase: true,
			afterRed: false,
			expected: {
				kind: 'refused',
				reason:
					'passes on the base too: the revision proves nothing; prove it red or accept it: lot accept <case> <reason>',
				onLotBase: true,
				overlaid: ['src/add.types.ts'],
				overlaidAdditive: ['src/add.types.ts'],
			},
		},
		{
			row: 'W2 passes after a red: only a new red proves it, marked',
			verdict: { kind: 'passes' },
			atLotBase: true,
			afterRed: true,
			expected: {
				kind: 'refused',
				reason:
					'passes on the base too: the revision proves nothing, and its red receipt rules out an accept; prove it red: in a test-writer station edit the test so it fails on the unchanged production (lot revised), then tdd red; when the case is a guard by nature, a person voids its red: lot voided <case> <reason>',
				onLotBase: true,
			},
		},
		{
			row: 'W3 passes off the lot base: it proves nothing, no mark',
			verdict: { kind: 'passes' },
			atLotBase: false,
			afterRed: false,
			expected: { kind: 'refused', reason: 'it ran green: this test proves nothing yet' },
		},
		{
			row: 'W4 refused at the lot base: its reason, marked',
			verdict: {
				kind: 'refused',
				reason: 'r',
				cannotJudge: true,
				evidence: [
					{ file: 'src/add.ts', target: 'src/add.constants.ts', names: ['ONE'], entirelyNew: true },
				],
			},
			atLotBase: true,
			afterRed: false,
			expected: { kind: 'refused', reason: 'r', onLotBase: true },
		},
		{
			row: 'W5 refused after a timeout: its reason, no mark',
			verdict: { kind: 'refused', reason: 'r', timedOut: true },
			atLotBase: true,
			afterRed: false,
			expected: { kind: 'refused', reason: 'r' },
		},
		{
			row: "W6 red: the failure's message, flagged red on base, at the base's production",
			verdict: {
				kind: 'red',
				failure: { kind: 'assertion', message: 'expected 2 to be 3' },
				productionHash: 'f'.repeat(64),
				overlaid: ['src/add.types.ts'],
			},
			atLotBase: true,
			afterRed: false,
			expected: {
				kind: 'red',
				message: 'expected 2 to be 3',
				flags: ['red on base'],
				productionHash: 'f'.repeat(64),
				overlaid: ['src/add.types.ts'],
			},
		},
		{
			row: 'W7 refused off the lot base: its reason, no mark',
			verdict: { kind: 'refused', reason: 'r' },
			atLotBase: false,
			afterRed: false,
			expected: { kind: 'refused', reason: 'r' },
		},
	])('$row', function ({ verdict, atLotBase, afterRed, expected }) {
		expect(revisedVerdictFieldsOf({ verdict, atLotBase, afterRed })).toStrictEqual(expected)
	})
})
