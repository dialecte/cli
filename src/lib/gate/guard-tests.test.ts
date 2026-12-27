/**
 * The guard tests' finder and run, on scratch trees of whole files: a file is a guard by a tag line of its head
 * comment; the run hands vitest the found files and names each failed one last. No vitest is started here.
 */
import { realpathSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { findGuardFiles, guardVitestWords, runGuardTests } from './guard-tests.ts'

import { describe, expect, it } from 'vitest'

import type {
	GuardTestsRun,
	GuardVitest,
	GuardVitestParams,
	GuardVitestRun,
} from './guard-tests.types.ts'

const BODY = "import { it } from 'vitest'\n\nit('holds', () => {})\n"
const BLOCK_TAGGED = `/**\n * Reads the whole tree.\n * @guard\n */\n${BODY}`
const LINE_TAGGED = `// @guard\n${BODY}`
const UNTAGGED = `/** Reads one module. */\n${BODY}`

/** A vitest that starts nothing: keeps what it was handed, writes a report of `results` (none: no report). */
function fakeVitest(params: {
	status: number | null
	output?: string
	results?: Record<string, 'passed' | 'failed'>
}): { runVitest: GuardVitest; calls: GuardVitestParams[] } {
	const calls: GuardVitestParams[] = []
	function runVitest(handed: GuardVitestParams): GuardVitestRun {
		calls.push(handed)
		if (params.results) {
			const testResults = Object.entries(params.results).map(([file, status]) => ({
				name: join(realpathSync(handed.root), file),
				status,
			}))
			writeFileSync(handed.report, JSON.stringify({ testResults }))
		}
		return { status: params.status, output: params.output ?? '' }
	}
	return { runVitest, calls }
}

/** A run with its output as lines, the last newline dropped. */
function withLines(run: GuardTestsRun) {
	return { exitCode: run.exitCode, output: run.output.trimEnd().split('\n') }
}

describe('the guard files', () => {
	it.each<{ name: string; path: string; content: string }>([
		{ name: 'a block head comment under src', path: 'src/a.test.ts', content: BLOCK_TAGGED },
		{ name: 'a line head comment under src', path: 'src/lib/b.test.ts', content: LINE_TAGGED },
		{ name: 'a line head comment under test', path: 'test/docs/c.test.ts', content: LINE_TAGGED },
		{
			name: 'a later line of a head of line comments',
			path: 'test/d.test.ts',
			content: `// Reads the workflows.\n// @guard\n${BODY}`,
		},
		{
			name: 'a tagged block after a leading line comment and a blank line',
			path: 'test/e.test.ts',
			content: `// @vitest-environment node\n\n${BLOCK_TAGGED}`,
		},
	])('a tag line in $name → found', ({ path, content }) => {
		const root = createScratchRepository({ [path]: content })

		expect(findGuardFiles({ root })).toEqual([path])
	})

	it.each<{ name: string; path: string; content: string }>([
		{ name: 'an untagged test file', path: 'src/other.test.ts', content: UNTAGGED },
		{
			name: 'the tag in a string on a line of its own',
			path: 'src/other.test.ts',
			content: `${UNTAGGED}\nconst text = \`\n * @guard\n// @guard\n\`\n`,
		},
		{
			name: 'the tag in a comment below the head comment',
			path: 'src/other.test.ts',
			content: `${UNTAGGED}\n// @guard\n\n/**\n * @guard\n */\n`,
		},
		{
			name: 'the tag inside a longer line of the head block',
			path: 'src/other.test.ts',
			content: `/**\n * @guard tests are elsewhere\n */\n${BODY}`,
		},
		{
			name: 'the tag inside a longer head line comment',
			path: 'src/other.test.ts',
			content: `// @guard tests are elsewhere\n${BODY}`,
		},
		{
			name: 'no head comment, the tag in a later block',
			path: 'src/other.test.ts',
			content: `${BODY}\n/**\n * @guard\n */\n`,
		},
		{
			name: 'no head comment, the tag in a later line comment',
			path: 'src/other.test.ts',
			content: `${BODY}\n// @guard\n`,
		},
		{ name: 'a tagged file that is no test', path: 'src/other.ts', content: LINE_TAGGED },
		{
			name: 'a tagged test file outside src and test',
			path: 'docs/other.test.ts',
			content: LINE_TAGGED,
		},
	])('$name → not found', ({ path, content }) => {
		const root = createScratchRepository({ 'src/tagged.test.ts': LINE_TAGGED, [path]: content })

		expect(findGuardFiles({ root })).toEqual(['src/tagged.test.ts'])
	})
})

describe('a guard run', () => {
	it('no tagged file → exit 1, its line, no vitest started', () => {
		const root = createScratchRepository({ 'src/a.test.ts': UNTAGGED })
		const fake = fakeVitest({ status: 0 })

		expect(runGuardTests({ root, runVitest: fake.runVitest })).toEqual({
			exitCode: 1,
			output: expect.stringContaining(
				'guard tests: no test file under src/ or test/ is tagged `@guard` in its head comment',
			),
		})
		expect(fake.calls).toEqual([])
	})

	it.each([0, 1, 3])(
		'vitest exits %i → it got exactly the found files, the code kept',
		(status) => {
			const root = createScratchRepository({
				'src/a.test.ts': BLOCK_TAGGED,
				'src/b.test.ts': UNTAGGED,
				'test/c.test.ts': LINE_TAGGED,
			})
			const fake = fakeVitest({
				status,
				results: { 'src/a.test.ts': status ? 'failed' : 'passed', 'test/c.test.ts': 'passed' },
			})

			expect(runGuardTests({ root, runVitest: fake.runVitest })).toMatchObject({ exitCode: status })
			expect(fake.calls).toMatchObject([{ root, files: ['src/a.test.ts', 'test/c.test.ts'] }])
		},
	)

	it('the words vitest gets → both reporters, the report file, the found files and no other', () => {
		const root = createScratchRepository({ 'src/a.test.ts': LINE_TAGGED })
		const report = join(root, 'report.json')

		expect(guardVitestWords({ root, files: ['src/a.test.ts'], report })).toEqual(
			expect.arrayContaining([
				'--reporter=default',
				'--reporter=json',
				`--outputFile.json=${report}`,
			]),
		)
		expect(
			guardVitestWords({ root, files: ['src/a.test.ts'], report }).filter(
				(word) => !word.startsWith('-'),
			),
		).toEqual([resolve(realpathSync(root), 'src/a.test.ts')])
	})

	it('two failed files → one `guard red:` line each, after the output, at its end', () => {
		const root = createScratchRepository({
			'src/a.test.ts': LINE_TAGGED,
			'src/b.test.ts': LINE_TAGGED,
			'test/c.test.ts': LINE_TAGGED,
		})
		const fake = fakeVitest({
			status: 1,
			output: 'what vitest printed\n',
			results: { 'src/a.test.ts': 'failed', 'src/b.test.ts': 'passed', 'test/c.test.ts': 'failed' },
		})

		expect(runGuardTests({ root, runVitest: fake.runVitest }).output.trimEnd().split('\n')).toEqual(
			['what vitest printed', 'guard red: src/a.test.ts', 'guard red: test/c.test.ts'],
		)
	})

	it.each<{ name: string; results?: Record<string, 'passed' | 'failed'> }>([
		{ name: 'no report written' },
		{ name: 'a report with no failed file', results: { 'src/a.test.ts': 'passed' } },
	])('vitest failing with $name → one line says no file was named, exit kept', ({ results }) => {
		const root = createScratchRepository({ 'src/a.test.ts': LINE_TAGGED })
		const fake = fakeVitest({ status: 2, output: 'vitest broke\n', results })

		expect(withLines(runGuardTests({ root, runVitest: fake.runVitest }))).toEqual({
			exitCode: 2,
			output: ['vitest broke', 'guard tests: vitest failed and its report names no failed file'],
		})
	})

	it('vitest killed, no report → exit 1, the line saying no file was named', () => {
		const root = createScratchRepository({ 'src/a.test.ts': LINE_TAGGED })
		const fake = fakeVitest({ status: null, output: 'vitest broke\n' })

		expect(withLines(runGuardTests({ root, runVitest: fake.runVitest }))).toEqual({
			exitCode: 1,
			output: ['vitest broke', 'guard tests: vitest failed and its report names no failed file'],
		})
	})

	it("every file passed → exit 0, vitest's output and nothing more", () => {
		const root = createScratchRepository({ 'src/a.test.ts': LINE_TAGGED })
		const fake = fakeVitest({
			status: 0,
			output: 'what vitest printed\n',
			results: { 'src/a.test.ts': 'passed' },
		})

		expect(runGuardTests({ root, runVitest: fake.runVitest })).toEqual({
			exitCode: 0,
			output: 'what vitest printed\n',
		})
	})
})
