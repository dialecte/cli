/**
 * The file-skip reader and `hasPositionalFilter` read the shared flag-value reader: a dashed value flag, a boolean's
 * `true`, a value equal to a skip word and a subcommand after a value are no file filter nor skip word.
 */
import { hasPositionalFilter, isFileNarrowed } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

const VITEST = './node_modules/.bin/vitest'

/** Whether a counting step running `run` skips files. */
function skippedBy(run: string): boolean {
	return isFileNarrowed({
		step: { name: 'tests', run, counts: 'tests' },
		packageJson: { scripts: {} },
	})
}

describe('isFileNarrowed: a dashed value flag takes its value', () => {
	it.each([
		{ words: '--test-timeout 5000' },
		{ words: '--hook-timeout 5' },
		{ words: '--test-name-pattern foo' },
	])('run $words → skips nothing', ({ words }) => {
		expect(skippedBy(`${VITEST} run ${words}`)).toBe(false)
	})
})

describe('isFileNarrowed: a boolean flag with true', () => {
	it('run --coverage.enabled true → skips nothing', () => {
		expect(skippedBy(`${VITEST} run --coverage.enabled true`)).toBe(false)
	})
})

describe('isFileNarrowed: a value equal to a skip word is no skip word', () => {
	it.each([
		{ words: '-t related' },
		{ words: '--dir related' },
		{ words: '--testNamePattern related' },
		{ words: '--coverage.include related' },
		{ words: '--test-timeout related' },
	])('run $words → skips nothing', ({ words }) => {
		expect(skippedBy(`${VITEST} run ${words}`)).toBe(false)
	})
})

describe('isFileNarrowed: a skip word read as a value in a chain', () => {
	it('tsc -p x && vitest run --reporter related → skips nothing', () => {
		expect(skippedBy(`tsc -p x && ${VITEST} run --reporter related`)).toBe(false)
	})
})

describe('hasPositionalFilter: the first word past a value is the run subcommand', () => {
	it('vitest --config x.ts run → no filter', () => {
		expect(hasPositionalFilter([VITEST, '--config', 'x.ts', 'run'])).toBe(false)
	})
})
