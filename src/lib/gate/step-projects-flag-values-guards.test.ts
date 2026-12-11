/**
 * guard: the file-skip reader as it was for the shapes the flag-value reader leaves alone: a real file after a value
 * flag, the equals forms, the old spellings, the conservative limits. The file imports only what the base holds.
 */
import { hasPositionalFilter, isFileNarrowed, testProjectsOf } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

const VITEST = './node_modules/.bin/vitest'

/** Whether a counting step running `run` (with the npm `scripts`) skips files. */
function skippedBy(params: { run: string; scripts?: Record<string, string> }): boolean {
	return isFileNarrowed({
		step: { name: 'tests', run: params.run, counts: 'tests' },
		packageJson: { scripts: params.scripts ?? {} },
	})
}

describe('guard: the equals forms take no value', () => {
	it.each([
		{ words: '--config=x.ts' },
		{ words: '--coverage.include=a' },
		{ words: '--test-timeout=5000' },
	])('guard: run $words → skips nothing', ({ words }) => {
		expect(skippedBy({ run: `${VITEST} run ${words}` })).toBe(false)
	})
})

describe('guard: a real file after a value flag is still a filter', () => {
	it('guard: run --config x.ts a.test.ts → skips files', () => {
		expect(skippedBy({ run: `${VITEST} run --config x.ts a.test.ts` })).toBe(true)
	})

	it('guard: an npm script with -- --config x.ts a.test.ts → skips files', () => {
		expect(
			skippedBy({
				run: 'npm run t -- --config x.ts a.test.ts',
				scripts: { t: `${VITEST} run` },
			}),
		).toBe(true)
	})

	it('guard: vitest --config x.ts run a.test.ts → a filter', () => {
		expect(hasPositionalFilter([VITEST, '--config', 'x.ts', 'run', 'a.test.ts'])).toBe(true)
	})
})

describe('guard: the conservative shapes stay marked', () => {
	it.each([
		{ words: 'related f' },
		{ words: '--globals a.test.ts' },
		{ words: '--unknown x' },
		{ words: '--pass-with-no-tests a.test.ts' },
		{ words: '--no-color true' },
	])('guard: run $words → skips files', ({ words }) => {
		expect(skippedBy({ run: `${VITEST} run ${words}` })).toBe(true)
	})
})

describe('guard: the spellings listed before keep their reading', () => {
	it.each([
		{ words: '--project a', skips: false },
		{ words: '-t foo', skips: false },
		{ words: '--bail 1', skips: false },
		{ words: '--shard 1/2', skips: true },
	])('guard: run $words → skips files: $skips', ({ words, skips }) => {
		expect(skippedBy({ run: `${VITEST} run ${words}` })).toBe(skips)
	})
})

/** The projects a counting step running `run` (with the npm `scripts`) claims. */
function claimOf(params: { run: string; scripts?: Record<string, string> }): string[] | undefined {
	return testProjectsOf({
		step: { name: 'tests', run: params.run, counts: 'tests' },
		packageJson: { scripts: params.scripts ?? {} },
	})
}

describe('guard: the project claim of a step with a narrowing word', () => {
	it.each([{ extra: '--shard 1/2' }, { extra: '-t foo' }])(
		'guard: an npm script run with -- $extra → no claim',
		({ extra }) => {
			expect(
				claimOf({ run: `npm run s -- ${extra}`, scripts: { s: `${VITEST} run --project a` } }),
			).toBeUndefined()
		},
	)

	it('guard: a command without vitest is read as it is → echo --reporter related && vitest run --project p → no claim', () => {
		expect(claimOf({ run: `echo --reporter related && ${VITEST} run --project p` })).toBeUndefined()
	})

	it.each([
		{ words: '--project p --config x.ts' },
		{ words: '--project p a.test.ts' },
		{ words: '--project p related f' },
	])('guard: run $words → no claim', ({ words }) => {
		expect(claimOf({ run: `${VITEST} run ${words}` })).toBeUndefined()
	})
})
