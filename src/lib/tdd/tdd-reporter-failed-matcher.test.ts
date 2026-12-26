/**
 * The reporter names the matcher that answered "no" (rows P-1 to P-4): read from vitest's matcher context on the
 * error itself, never from its cause nor from `actual` and `expected`.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import TddReporter from './tdd-reporter.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReportedModule } from './tdd.types.ts'
import type { Reporter, TestModule } from 'vitest/node'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** One test module of one failed case holding `errors`, as vitest hands it to a reporter. */
function moduleWithErrors(errors: readonly object[]): TestModule {
	const testCase = {
		fullName: 'add > one plus two',
		project: { name: '' },
		location: { line: 3, column: 2 },
		result: () => ({ state: 'failed', errors }),
	}
	const testModule = {
		moduleId: '/package/src/add.test.ts',
		errors: () => [],
		children: { allTests: () => [testCase][Symbol.iterator](), allSuites: () => [] },
	}
	return testModule as unknown as TestModule
}

/** The modules the reporter writes for `modules` at the end of a run, read back from its report file. */
function reportOf(modules: TestModule[]): ReportedModule[] {
	const path = join(temporaryFolder('dialecte-tdd-reporter-'), 'report.json')
	vi.stubEnv('DIALECTE_TDD_REPORT', path)
	const reporter: Reporter = new TddReporter()
	reporter.onTestRunEnd?.(modules, [], 'failed')
	return JSON.parse(readFileSync(path, 'utf8')) as ReportedModule[]
}

const MISS = {
	name: 'Error',
	message: 'expect(received).toBeOneOf()',
	stacks: [],
	__vitest_error_context__: { assertionName: 'toBeOneOf', meta: {} },
}

/** The same error without the matcher context. */
const UNMARKED = { name: 'Error', message: 'wrapped', stacks: [] }

/** Each row: the errors of a case, and the `failedMatcher` each reported error holds (undefined: none). */
const CASES: Record<string, { errors: object[]; failedMatchers: (string | undefined)[] }> = {
	"an error holding vitest's matcher context → failedMatcher names the matcher": {
		errors: [MISS],
		failedMatchers: ['toBeOneOf'],
	},
	'the context on the cause only → no failedMatcher': {
		errors: [{ ...UNMARKED, cause: MISS }],
		failedMatchers: [undefined],
	},
	'a context that is no object, or names no matcher → no failedMatcher': {
		errors: [
			{ ...UNMARKED, __vitest_error_context__: 'toBeOneOf' },
			{ ...UNMARKED, __vitest_error_context__: null },
			{ ...UNMARKED, __vitest_error_context__: {} },
			{ ...UNMARKED, __vitest_error_context__: { assertionName: '' } },
			{ ...UNMARKED, __vitest_error_context__: { assertionName: 3 } },
		],
		failedMatchers: [undefined, undefined, undefined, undefined, undefined],
	},
	'actual and expected but no context → no failedMatcher': {
		errors: [{ ...UNMARKED, actual: '-1', expected: '3' }],
		failedMatchers: [undefined],
	},
}

/** The `failedMatcher` a reported error holds; undefined when it holds none. */
function failedMatcherIn(error: object): unknown {
	return 'failedMatcher' in error ? error.failedMatcher : undefined
}

describe('the reported failed matcher', () => {
	for (const [name, row] of Object.entries(CASES))
		it(name, () => {
			const [reported] = reportOf([moduleWithErrors(row.errors)])

			expect(reported.cases[0].errors.map(failedMatcherIn)).toEqual(row.failedMatchers)
		})
})
