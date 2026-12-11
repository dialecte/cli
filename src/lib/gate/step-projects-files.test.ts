/** `isFileNarrowed`: a vitest test step whose command, or the npm script it runs, skips files. */
import { isFileNarrowed } from './step-projects.ts'

import { describe, expect, it } from 'vitest'

const VITEST = './node_modules/.bin/vitest'

/** Whether a step running `run` (counting tests unless `counts` says otherwise) skips files. */
async function skippedBy(params: {
	run: string
	scripts?: Record<string, string>
	counts?: 'tests' | undefined
}): Promise<boolean> {
	return isFileNarrowed({
		step: {
			name: 'tests',
			run: params.run,
			...('counts' in params ? { counts: params.counts } : { counts: 'tests' as const }),
		},
		packageJson: { scripts: params.scripts ?? {} },
	})
}

describe('isFileNarrowed: each file-skipping word alone', () => {
	it.each([
		{ words: '--shard 1/2' },
		{ words: '--exclude x' },
		{ words: '--changed' },
		{ words: '--related f' },
	])('run $words → skips files', async ({ words }) => {
		await expect(skippedBy({ run: `${VITEST} run ${words}` })).resolves.toBe(true)
	})

	it('related f → skips files', async () => {
		await expect(skippedBy({ run: `${VITEST} related f` })).resolves.toBe(true)
	})
})

describe('isFileNarrowed: the equals forms and a changed ref', () => {
	it.each([
		{ words: '--shard=1/2' },
		{ words: '--exclude=x' },
		{ words: '--changed=HEAD~1' },
		{ words: '--changed HEAD~1' },
		{ words: '--related=f' },
	])('run $words → skips files', async ({ words }) => {
		await expect(skippedBy({ run: `${VITEST} run ${words}` })).resolves.toBe(true)
	})
})

describe('isFileNarrowed: the words that skip no file', () => {
	it.each([
		{ words: '--bail 1' },
		{ words: '--project a' },
		{ words: '--project=a' },
		{ words: '--reporter dot' },
		{ words: '--retry 2' },
		{ words: '' },
		{ words: '-t foo' },
		{ words: '--coverage' },
	])('run $words → skips nothing', async ({ words }) => {
		await expect(skippedBy({ run: `${VITEST} run ${words}` })).resolves.toBe(false)
	})

	it.each([{ redirection: '2>&1' }, { redirection: '> out.txt' }])(
		'a redirection $redirection is no file filter → skips nothing',
		async ({ redirection }) => {
			await expect(skippedBy({ run: `${VITEST} run ${redirection}` })).resolves.toBe(false)
		},
	)
})

describe('isFileNarrowed: a positional file filter', () => {
	it.each([
		{ run: `${VITEST} run a.test.ts` },
		{ run: 'npx vitest src/a.test.ts' },
		{ run: `${VITEST} a b` },
		{ run: 'npx vitest run -- a.test.ts' },
	])('$run → skips files', async ({ run }) => {
		await expect(skippedBy({ run })).resolves.toBe(true)
	})
})

describe('isFileNarrowed: the npm script a step runs', () => {
	it('arguments after -- naming a file join the script → skips files', async () => {
		await expect(
			skippedBy({
				run: 'npm run test -- a.test.ts',
				scripts: { test: `${VITEST} run` },
			}),
		).resolves.toBe(true)
	})

	it('a script with no skipping word, run as is → skips nothing', async () => {
		await expect(
			skippedBy({ run: 'npm run test', scripts: { test: `${VITEST} run` } }),
		).resolves.toBe(false)
	})

	it('a script holding --shard, or arguments after -- adding it → skips files', async () => {
		await expect(
			skippedBy({ run: 'npm run test', scripts: { test: `${VITEST} run --shard 1/2` } }),
		).resolves.toBe(true)
		await expect(
			skippedBy({
				run: 'npm run test -- --shard 1/2',
				scripts: { test: `${VITEST} run` },
			}),
		).resolves.toBe(true)
	})
})

describe('isFileNarrowed: a chain of commands', () => {
	it('a skipping word in the vitest command of a chain → skips files', async () => {
		await expect(skippedBy({ run: `a && ${VITEST} --shard 1/2` })).resolves.toBe(true)
	})

	it('a positional word of a non-vitest command → skips nothing', async () => {
		await expect(skippedBy({ run: `tsc a.ts && ${VITEST} run` })).resolves.toBe(false)
	})

	it('a positional file in the second vitest command → skips files', async () => {
		await expect(skippedBy({ run: `${VITEST} run && ${VITEST} run b.test.ts` })).resolves.toBe(true)
	})
})

describe('isFileNarrowed: only a vitest test step', () => {
	it('a command that is not vitest, or a step that counts no test → skips nothing', async () => {
		await expect(skippedBy({ run: 'tsc a.ts --shard' })).resolves.toBe(false)
		await expect(skippedBy({ run: 'eslint --exclude x src' })).resolves.toBe(false)
		await expect(skippedBy({ run: `${VITEST} run --shard 1/2`, counts: undefined })).resolves.toBe(
			false,
		)
	})
})
