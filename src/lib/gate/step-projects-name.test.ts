/** `isNameNarrowed`: a vitest test step whose command, or the npm script it runs, filters the tests it runs by name. */
import { isNameNarrowed, testProjectsOf } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

const VITEST = './node_modules/.bin/vitest'

/** Whether a step running `run` (counting tests unless `counts` says otherwise) is narrowed by name. */
async function narrowedBy(params: {
	run: string
	scripts?: Record<string, string>
	counts?: 'tests' | undefined
}): Promise<boolean> {
	return isNameNarrowed({
		step: {
			name: 'tests',
			run: params.run,
			...('counts' in params ? { counts: params.counts } : { counts: 'tests' as const }),
		},
		packageJson: { scripts: params.scripts ?? {} },
	})
}

describe('isNameNarrowed: a name filter in the command', () => {
	it.each([
		{ spelling: '-t foo' },
		{ spelling: '-t=foo' },
		{ spelling: '--testNamePattern foo' },
		{ spelling: '--testNamePattern=foo' },
		{ spelling: '--test-name-pattern foo' },
		{ spelling: '--test-name-pattern=foo' },
		{ spelling: '--tagsFilter a' },
		{ spelling: '--tagsFilter=a' },
		{ spelling: '--tags-filter a' },
		{ spelling: '--tags-filter=a' },
	])('$spelling → narrowed', async ({ spelling }) => {
		await expect(narrowedBy({ run: `${VITEST} run ${spelling}` })).resolves.toBe(true)
	})

	it('the filter after other flags, or in the second command of a chain → narrowed', async () => {
		await expect(narrowedBy({ run: `${VITEST} run --project a --changed -t foo` })).resolves.toBe(
			true,
		)
		await expect(narrowedBy({ run: `npm run build && ${VITEST} run -t foo` })).resolves.toBe(true)
	})

	it('a command the project reader refuses (a file filter), holding the filter → narrowed', async () => {
		await expect(narrowedBy({ run: `${VITEST} run src/a.test.ts -t foo` })).resolves.toBe(true)
	})
})

describe('isNameNarrowed: the words that choose files, not names', () => {
	it.each([
		{ run: `${VITEST} run` },
		{ run: `${VITEST} run --shard 1/2` },
		{ run: `${VITEST} run --exclude src/a.test.ts` },
		{ run: `${VITEST} run --bail 1` },
		{ run: `${VITEST} run --changed` },
		{ run: `${VITEST} related src/a.ts` },
		{ run: `${VITEST} run --related src/a.ts` },
		{ run: `${VITEST} run --project a` },
	])('$run → not narrowed', async ({ run }) => {
		await expect(narrowedBy({ run })).resolves.toBe(false)
	})
})

describe('isNameNarrowed: the npm script a step runs', () => {
	it('a script holding the filter, or arguments after -- adding it → narrowed', async () => {
		await expect(
			narrowedBy({ run: 'npm run s', scripts: { s: `${VITEST} run -t foo` } }),
		).resolves.toBe(true)
		await expect(
			narrowedBy({
				run: 'npm run s -- -t foo',
				scripts: { s: `${VITEST} run` },
			}),
		).resolves.toBe(true)
	})

	it('a script without the filter → not narrowed', async () => {
		await expect(
			narrowedBy({
				run: 'npm run s',
				scripts: { s: `${VITEST} run --shard 1/2` },
			}),
		).resolves.toBe(false)
	})
})

describe('isNameNarrowed: only a vitest test step', () => {
	it('a command that is not vitest, or a step that counts no test → not narrowed', async () => {
		await expect(narrowedBy({ run: 'tsc -t foo' })).resolves.toBe(false)
		await expect(narrowedBy({ run: `${VITEST} run -t foo`, counts: undefined })).resolves.toBe(
			false,
		)
	})
})

describe('testProjectsOf: the tag filter narrows like the name filter', () => {
	it('a project and --tagsFilter=a → no list', () => {
		expect(
			testProjectsOf({
				step: {
					name: 'tests',
					run: `${VITEST} run --project p --tagsFilter=a`,
					counts: 'tests',
				},
				packageJson: { scripts: {} },
			}),
		).toBeUndefined()
	})
})
