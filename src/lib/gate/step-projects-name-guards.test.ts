/** guard: `testProjectsOf` claims no project for a tag filter given with a space (the base already refuses it). */
import { testProjectsOf } from './step-projects.ts'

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
