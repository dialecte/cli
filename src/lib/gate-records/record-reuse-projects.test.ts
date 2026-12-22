/** `reusedResults`: a reused record keeps the projects its origin recorded. */
import { gateRecordOf } from '../../../test/gate-record-fixtures.ts'
import { reusedResults } from './record-reuse.ts'

import { describe, expect, it } from 'vitest'

const RECORD = gateRecordOf({
	mode: 'full',
	at: '2026-11-09T10:00:00.000Z',
	head: 'a'.repeat(40),
	stateHash: 'b'.repeat(64),
	steps: [
		{
			name: 'tests',
			status: 'passed',
			counts: { tests: { passed: 5, failed: 0, skipped: 0, total: 5 } },
			testStep: true,
			selects: 'all',
			projects: ['a', 'b'],
		},
		{ name: 'check', status: 'passed', counts: {} },
	],
})

describe('reusedResults: the projects of the origin', () => {
	it('a recorded step with projects → its result keeps them; a step without any has none', () => {
		expect(
			reusedResults({
				record: RECORD,
				steps: [{ name: 'tests', run: 'true' }],
			}).map((result) => ({
				name: result.step.name,
				projects: result.projects,
			})),
		).toEqual([
			{ name: 'tests', projects: ['a', 'b'] },
			{ name: 'check', projects: undefined },
		])
	})
})
