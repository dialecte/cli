/**
 * The reporter keeps case titles whole under every vitest it supports (vitest 5's own key, vitest 4's chai threshold)
 * and refuses any other, and it bounds every error message it writes.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import {
	REPORTED_MESSAGE_LIMIT,
	TITLE_CUT_UNKNOWN,
	UNPRINTABLE_VALUE,
} from './tdd-reporter.constants.ts'
import TddReporter, { titleCutOf } from './tdd-reporter.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type {
	OutsideError,
	ReportedError,
	ReportedModule,
	RunnerError,
	TitleCut,
	TitleCutConfig,
} from './tdd.types.ts'
import type { Reporter, TestModule, TestSuite, Vitest } from 'vitest/node'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('titleCutOf', () => {
	const CASES: Record<string, { config: TitleCutConfig; version: string; cut: TitleCut }> = {
		'a config holding vitest 5 own key → that key set to 0, chaiConfig left alone': {
			config: { taskTitleValueFormatTruncate: 40, chaiConfig: { truncateThreshold: 40 } },
			version: '5.1.2',
			cut: { taskTitleValueFormatTruncate: 0 },
		},
		'a config holding vitest 5 own key under a 4.x version → the key decides: set to 0': {
			config: { taskTitleValueFormatTruncate: 40, chaiConfig: { truncateThreshold: 40 } },
			version: '4.3.0',
			cut: { taskTitleValueFormatTruncate: 0 },
		},
		'a vitest 4 config → chaiConfig.truncateThreshold 0, its other keys kept': {
			config: { chaiConfig: { truncateThreshold: 40, showDiff: true } },
			version: '4.1.12',
			cut: { chaiConfig: { truncateThreshold: 0, showDiff: true } },
		},
		'a vitest 4 config without chaiConfig → a chaiConfig of the threshold 0 alone': {
			config: {},
			version: '4.0.0',
			cut: { chaiConfig: { truncateThreshold: 0 } },
		},
	}

	for (const [name, row] of Object.entries(CASES))
		it(name, () => {
			expect(titleCutOf({ config: row.config, version: row.version })).toEqual(row.cut)
		})

	it('a vitest with neither shape (major 3) → refused with TITLE_CUT_UNKNOWN naming its version', () => {
		expect(() => titleCutOf({ config: { chaiConfig: {} }, version: '3.2.4' })).toThrow(
			TITLE_CUT_UNKNOWN.replace('{version}', '3.2.4'),
		)
	})
})

/** A vitest of `version` whose projects hold `configs`, as it hands itself to a reporter's onInit. */
function vitestOf(params: { version: string; configs: TitleCutConfig[] }): Vitest {
	return {
		version: params.version,
		projects: params.configs.map((config) => ({ config })),
	} as unknown as Vitest
}

describe('onInit', () => {
	it('a vitest 4 of two projects → each project keeps its titles whole, its other chai keys kept', () => {
		const vitest = vitestOf({
			version: '4.1.12',
			configs: [{ chaiConfig: { showDiff: true } }, { chaiConfig: { truncateThreshold: 40 } }],
		})

		new TddReporter().onInit(vitest)

		expect(vitest.projects.map((project) => project.config.chaiConfig)).toEqual([
			{ showDiff: true, truncateThreshold: 0 },
			{ truncateThreshold: 0 },
		])
	})

	it('a vitest 3 → onInit throws TITLE_CUT_UNKNOWN naming its version', () => {
		const vitest = vitestOf({ version: '3.2.4', configs: [{ chaiConfig: {} }] })

		expect(() => new TddReporter().onInit(vitest)).toThrow(
			TITLE_CUT_UNKNOWN.replace('{version}', '3.2.4'),
		)
	})
})

/** One test module of one failed case whose error message is `message`, as vitest hands it to a reporter. */
function moduleWithMessage(message: string): TestModule {
	const testCase = {
		fullName: 'add > one plus two',
		project: { name: '' },
		location: { line: 3, column: 2 },
		result: () => ({ state: 'failed', errors: [{ name: 'AssertionError', message, stacks: [] }] }),
	}
	const testModule = {
		moduleId: '/package/src/add.test.ts',
		project: { name: '' },
		errors: () => [],
		children: {
			allTests: () => [testCase][Symbol.iterator](),
			allSuites: () => [][Symbol.iterator](),
		},
	}
	return testModule as unknown as TestModule
}

/**
 * The modules the reporter writes for `modules` and the run's unhandled errors at the end of a run, read back from
 * its report file; vitest hands itself to the reporter first, its config holding whether unhandled errors are ignored.
 */
function reportOfRun(params: {
	modules: TestModule[]
	unhandled?: RunnerError[]
	ignoresUnhandled?: boolean
}): ReportedModule[] {
	const path = join(temporaryFolder('dialecte-tdd-reporter-'), 'report.json')
	vi.stubEnv('DIALECTE_TDD_REPORT', path)
	const reporter: Pick<Reporter, 'onInit' | 'onTestRunEnd'> = new TddReporter()
	reporter.onInit?.({
		version: '4.1.12',
		projects: [],
		config: { dangerouslyIgnoreUnhandledErrors: params.ignoresUnhandled ?? false },
	} as unknown as Vitest)
	reporter.onTestRunEnd?.(
		params.modules,
		(params.unhandled ?? []) as unknown as Parameters<NonNullable<Reporter['onTestRunEnd']>>[1],
		'failed',
	)
	return JSON.parse(readFileSync(path, 'utf8')) as ReportedModule[]
}

/** The modules the reporter writes for `modules` at the end of a run with no unhandled error. */
function reportOf(modules: TestModule[]): ReportedModule[] {
	return reportOfRun({ modules })
}

describe('the reported error messages', () => {
	it('a 10,000-character assertion message → its first 4000 characters, then the count of the rest', () => {
		const message = 'x'.repeat(10_000)

		const [reported] = reportOf([moduleWithMessage(message)])

		expect(reported.cases[0].errors[0].message).toBe(
			`${'x'.repeat(REPORTED_MESSAGE_LIMIT)} … (6000 more characters)`,
		)
	})

	it('a message of exactly 4000 characters → kept whole, no count', () => {
		const message = 'x'.repeat(REPORTED_MESSAGE_LIMIT)

		const [reported] = reportOf([moduleWithMessage(message)])

		expect(reported.cases[0].errors[0].message).toBe(message)
	})
})

const TEST_FILE = '/package/src/add.test.ts'
const FRAME = { file: TEST_FILE, line: 3, column: 1 }

/** An error as vitest hands it to a reporter, its first frame in the test file. */
function thrown(message: string, type?: string): RunnerError {
	return { name: 'Error', message, stacks: [FRAME], ...(type && { type }) }
}

/** An unhandled rejection whose `fields` hold the raw values vitest keeps, strings or not. */
function thrownRaw(fields: Record<string, unknown>): RunnerError {
	return { ...thrown('', 'Unhandled Rejection'), ...fields } as RunnerError
}

/** The same error as the reporter writes it. */
function written(message: string): ReportedError {
	return { name: 'Error', message, frames: [FRAME] }
}

/** A test module of one failed case in `project`, holding a suite `s` when `suiteErrors` are given. */
function moduleOf(params: {
	file?: string
	project?: string
	suiteErrors?: RunnerError[]
}): TestModule {
	const project = { name: params.project ?? '' }
	const testCase = {
		fullName: 's > one',
		project,
		location: { line: 3, column: 2 },
		result: () => ({ state: 'failed', errors: [] }),
	}
	const suites = params.suiteErrors
		? [{ fullName: 's', project, errors: () => params.suiteErrors } as unknown as TestSuite]
		: []
	const testModule = {
		moduleId: params.file ?? TEST_FILE,
		project,
		errors: () => [],
		children: {
			allTests: () => [testCase][Symbol.iterator](),
			allSuites: () => suites[Symbol.iterator](),
		},
	}
	return testModule as unknown as TestModule
}

describe('the errors no case holds', () => {
	const CASES: Record<
		string,
		{
			modules: TestModule[]
			unhandled: RunnerError[]
			ignoresUnhandled?: boolean
			outside: OutsideError[][]
		}
	> = {
		'a suite holding an error → written with the file and the suite as where': {
			modules: [moduleOf({ suiteErrors: [thrown('suite after')] })],
			unhandled: [],
			outside: [[{ where: `${TEST_FILE} > s`, error: written('suite after') }]],
		},
		'a suite error in a named project → the project between the file and the suite': {
			modules: [moduleOf({ project: 'browser', suiteErrors: [thrown('suite after')] })],
			unhandled: [],
			outside: [[{ where: `${TEST_FILE} [browser] > s`, error: written('suite after') }]],
		},
		'an unhandled error with a type → written with its type as where': {
			modules: [moduleOf({})],
			unhandled: [thrown('floating', 'Unhandled Rejection')],
			outside: [[{ where: 'Unhandled Rejection', error: written('floating') }]],
		},
		'an unhandled error without a type → written as Unhandled Error': {
			modules: [moduleOf({})],
			unhandled: [thrown('floating')],
			outside: [[{ where: 'Unhandled Error', error: written('floating') }]],
		},
		'two modules and one unhandled error → the entry in both modules': {
			modules: [moduleOf({}), moduleOf({ file: '/package/src/other.test.ts' })],
			unhandled: [thrown('floating', 'Unhandled Rejection')],
			outside: [
				[{ where: 'Unhandled Rejection', error: written('floating') }],
				[{ where: 'Unhandled Rejection', error: written('floating') }],
			],
		},
		'a suite holding two errors and an unhandled one → the two suite entries in order, then the unhandled one':
			{
				modules: [moduleOf({ suiteErrors: [thrown('suite after'), thrown('suite later')] })],
				unhandled: [thrown('floating', 'Unhandled Rejection')],
				outside: [
					[
						{ where: `${TEST_FILE} > s`, error: written('suite after') },
						{ where: `${TEST_FILE} > s`, error: written('suite later') },
						{ where: 'Unhandled Rejection', error: written('floating') },
					],
				],
			},
		'unhandled errors the config ignores beside a suite error → only the suite entry written': {
			modules: [moduleOf({ suiteErrors: [thrown('suite after')] })],
			unhandled: [thrown('floating', 'Unhandled Rejection')],
			ignoresUnhandled: true,
			outside: [[{ where: `${TEST_FILE} > s`, error: written('suite after') }]],
		},
		'an unhandled error with a stack string and no stacks → written with no frames': {
			modules: [moduleOf({})],
			unhandled: [
				{
					name: 'Error',
					message: 'floating',
					stack: `Error: floating\n    at ${TEST_FILE}:3:1`,
					type: 'Unhandled Rejection',
				} as RunnerError,
			],
			outside: [
				[
					{
						where: 'Unhandled Rejection',
						error: { name: 'Error', message: 'floating', frames: [] },
					},
				],
			],
		},
		'an unhandled error whose message is a number → written as its text': {
			modules: [moduleOf({})],
			unhandled: [thrownRaw({ message: 42 })],
			outside: [[{ where: 'Unhandled Rejection', error: written('42') }]],
		},
		'an unhandled error whose message is an object → written as its JSON': {
			modules: [moduleOf({})],
			unhandled: [thrownRaw({ message: { x: 1 } })],
			outside: [[{ where: 'Unhandled Rejection', error: written('{"x":1}') }]],
		},
		'an unhandled error whose message JSON cannot write → named as unprintable': {
			modules: [moduleOf({})],
			unhandled: [thrownRaw({ message: 1n })],
			outside: [[{ where: 'Unhandled Rejection', error: written(UNPRINTABLE_VALUE) }]],
		},
		'an unhandled error whose name is an object → written as its JSON': {
			modules: [moduleOf({})],
			unhandled: [thrownRaw({ message: 'm', name: { x: 1 } })],
			outside: [[{ where: 'Unhandled Rejection', error: { ...written('m'), name: '{"x":1}' } }]],
		},
		'an unhandled error whose stacks is no list → written without frames': {
			modules: [moduleOf({})],
			unhandled: [thrownRaw({ message: 'm', stacks: 'no' })],
			outside: [[{ where: 'Unhandled Rejection', error: { ...written('m'), frames: [] } }]],
		},
	}

	for (const [name, row] of Object.entries(CASES))
		it(name, () => {
			const reported = reportOfRun(row)

			expect(reported.map((module) => module.outsideErrors)).toEqual(row.outside)
		})

	const NONE: Record<string, { unhandled: RunnerError[]; ignoresUnhandled: boolean }> = {
		'only a failed case → no outsideErrors key': { unhandled: [], ignoresUnhandled: false },
		'an unhandled error the config ignores → no outsideErrors key': {
			unhandled: [thrown('floating', 'Unhandled Rejection')],
			ignoresUnhandled: true,
		},
	}

	for (const [name, row] of Object.entries(NONE))
		it(name, () => {
			const [reported] = reportOfRun({ modules: [moduleOf({})], ...row })

			expect(reported).not.toHaveProperty('outsideErrors')
		})
})
