/**
 * `isFileNarrowed` and the owed-keys rewrite read the completed vitest value-flag list: the value of a spaced value
 * flag (exact spelling) is no file filter, in a plain command, a chain, behind a launcher and in an npm script.
 */
import { withoutChangedWord } from './owed-keys.ts'
import { isFileNarrowed } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

const VITEST = './node_modules/.bin/vitest'

/** Whether a counting step running `run` (with the npm `scripts`) skips files. */
function skippedBy(params: { run: string; scripts?: Record<string, string> }): boolean {
	return isFileNarrowed({
		step: { name: 'tests', run: params.run, counts: 'tests' },
		packageJson: { scripts: params.scripts ?? {} },
	})
}

describe('isFileNarrowed: a spaced value flag takes its value', () => {
	it.each([
		{ words: '--config x.ts' },
		{ words: '-c x.ts' },
		{ words: '--root pkg' },
		{ words: '-r pkg' },
		{ words: '--dir src' },
		{ words: '--coverage.include a' },
		{ words: '--coverage.reportsDirectory d' },
		{ words: '--sequence.hooks list' },
	])('run $words → skips nothing', ({ words }) => {
		expect(skippedBy({ run: `${VITEST} run ${words}` })).toBe(false)
	})
})

describe('isFileNarrowed: a value flag in a chain, behind a launcher, in an npm script', () => {
	it.each([
		{ run: `a && ${VITEST} run --dir x` },
		{ run: `env -u X ${VITEST} run --dir x` },
		{ run: `tsc -t x && ${VITEST} run --dir src` },
	])('$run → skips nothing', ({ run }) => {
		expect(skippedBy({ run })).toBe(false)
	})

	it('arguments after -- naming a value flag join the script → skips nothing', () => {
		expect(skippedBy({ run: 'npm run t -- --config x.ts', scripts: { t: `${VITEST} run` } })).toBe(
			false,
		)
	})
})

describe('withoutChangedWord: a changed-only step with a value flag', () => {
	it('--changed with a spaced value flag → rewritable, the flag and its value kept', () => {
		expect(withoutChangedWord({ run: `${VITEST} run --changed --coverage.include a` })).toEqual({
			run: `${VITEST} run --coverage.include a`,
		})
	})
})
