/** guard: `testProjectsOf` claims no project for a tag filter given with a space (the base already refuses it). */
import { isNameNarrowed, testProjectsOf } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

describe('guard: testProjectsOf and the tag filter', () => {
	it('guard: a project and --tagsFilter a with a space → no list', () => {
		expect(
			testProjectsOf({
				step: {
					name: 'tests',
					run: './node_modules/.bin/vitest run --project p --tagsFilter a',
					counts: 'tests',
				},
				packageJson: { scripts: {} },
			}),
		).toBeUndefined()
	})
})

describe('guard: isNameNarrowed reads every command of a chain', () => {
	it('guard: tsc -t x && vitest run → narrowed (the safe direction: the step clears nothing)', () => {
		expect(
			isNameNarrowed({
				step: {
					name: 'tests',
					run: 'tsc -t x && ./node_modules/.bin/vitest run',
					counts: 'tests',
				},
				packageJson: { scripts: {} },
			}),
		).toBe(true)
	})
})
