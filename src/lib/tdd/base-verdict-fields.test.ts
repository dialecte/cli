/** The ran-green map: what a verdict of a run on the lot base records for a case that ran green. */
import { ranGreenVerdictFieldsOf } from './base-verdict-fields.ts'

import { describe, expect, it } from 'vitest'

import type { BaseRedVerdict } from './base-red.types.ts'
import type { BaseVerdictFields } from './base-verdict-fields.types.ts'

type Row = {
	row: string
	verdict: BaseRedVerdict | undefined
	expected: BaseVerdictFields
}

describe('ranGreenVerdictFieldsOf', function () {
	it.each<Row>([
		{
			row: 'V1 passes with overlaid files: existing behaviour, marked, the overlay fields',
			verdict: {
				kind: 'passes',
				overlaid: ['src/add.constants.ts', 'src/add.types.ts'],
				overlaidAdditive: ['src/add.types.ts'],
			},
			expected: {
				kind: 'refused',
				reason: 'it ran green and passes on the lot base: existing behaviour',
				onLotBase: true,
				overlaid: ['src/add.constants.ts', 'src/add.types.ts'],
				overlaidAdditive: ['src/add.types.ts'],
			},
		},
		{
			row: 'V2 red: written after the code, marked',
			verdict: {
				kind: 'red',
				failure: { kind: 'assertion', message: 'expected 2 to be 3' },
				productionHash: 'e'.repeat(64),
			},
			expected: {
				kind: 'refused',
				reason: 'it ran green and fails on the lot base: written after the code',
				onLotBase: true,
			},
		},
		{
			row: 'V3 refused: the base cannot judge it, with its reason, marked',
			verdict: {
				kind: 'refused',
				reason: 'r',
				cannotJudge: true,
				evidence: [
					{ file: 'src/add.ts', target: 'src/add.constants.ts', names: ['ONE'], entirelyNew: true },
				],
			},
			expected: {
				kind: 'refused',
				reason: 'it ran green: this test proves nothing yet; the lot base cannot judge it: r',
				onLotBase: true,
			},
		},
		{
			row: 'V4 refused after a timeout: the same reason, no mark',
			verdict: { kind: 'refused', reason: 'r', timedOut: true },
			expected: {
				kind: 'refused',
				reason: 'it ran green: this test proves nothing yet; the lot base cannot judge it: r',
			},
		},
		{
			row: 'V5 no verdict: the base cannot judge it, marked',
			verdict: undefined,
			expected: {
				kind: 'refused',
				reason:
					'it ran green: this test proves nothing yet; the lot base cannot judge it: no verdict',
				onLotBase: true,
			},
		},
	])('$row', function ({ verdict, expected }) {
		expect(ranGreenVerdictFieldsOf({ verdict })).toStrictEqual(expected)
	})
})
