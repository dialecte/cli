/**
 * `testProjectsOf` reads the values of vitest options: a value flag or a boolean's `true` beside `--project` keeps the
 * claim, and a value equal to a skip word is no skip word, also in a chain.
 */
import { testProjectsOf } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

const VITEST = './node_modules/.bin/vitest'

/** The projects a counting step running `run` claims. */
function claimOf(run: string): string[] | undefined {
	return testProjectsOf({
		step: { name: 'tests', run, counts: 'tests' },
		packageJson: { scripts: {} },
	})
}

describe('testProjectsOf: a value flag beside --project', () => {
	it.each([
		{ words: '--project p --test-timeout 5000' },
		{ words: '--project p --coverage.enabled true' },
	])('run $words → claims p', ({ words }) => {
		expect(claimOf(`${VITEST} run ${words}`)).toEqual(['p'])
	})
})

describe('testProjectsOf: a value equal to a skip word', () => {
	it('--project p --reporter related → claims p', () => {
		expect(claimOf(`${VITEST} run --project p --reporter related`)).toEqual(['p'])
	})

	it('--project related → claims related', () => {
		expect(claimOf(`${VITEST} run --project related`)).toEqual(['related'])
	})

	it('echo x && vitest run --project p --reporter related → claims p', () => {
		expect(claimOf(`echo x && ${VITEST} run --project p --reporter related`)).toEqual(['p'])
	})
})
