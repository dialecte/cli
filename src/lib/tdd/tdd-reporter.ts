/**
 * The vitest reporter `dialecte tdd` runs a package's tests with: at the end of the run it writes every test
 * file it saw - its collection errors, and each case with its full name, state, project, location and
 * errors (name, message, parsed frames, the matcher that answered "no"), and the errors no case holds (its
 * suites' and the run's unhandled ones) - as JSON to the file `DIALECTE_TDD_REPORT` names. At the start of the
 * run it keeps every project's case titles whole. Loaded by
 * vitest from the cli's own folder: it imports nothing at run time but node's file system (its constants file is
 * bundled into it).
 */
import { writeFileSync } from 'node:fs'

import {
	REPORTED_MESSAGE_LIMIT,
	TITLE_CUT_UNKNOWN,
	UNPRINTABLE_VALUE,
	VITEST_SKIPPED_MODES,
} from './tdd-reporter.constants.ts'

import type {
	OutsideError,
	ReportedError,
	ReportedModule,
	RunnerError,
	TitleCut,
	TitleCutConfig,
} from './tdd.types.ts'
import type { Reporter, TestModule, TestSuite, Vitest } from 'vitest/node'

/**
 * The keys that keep a project's table-row titles whole under the installed vitest: its own key when its config has
 * one, else the chai threshold of vitest 4; any other version is refused (`TITLE_CUT_UNKNOWN`).
 */
export function titleCutOf(params: { config: TitleCutConfig; version: string }): TitleCut {
	if ('taskTitleValueFormatTruncate' in params.config) return { taskTitleValueFormatTruncate: 0 }
	if (params.version.split('.')[0] === '4')
		return { chaiConfig: { ...params.config.chaiConfig, truncateThreshold: 0 } }
	throw new Error(TITLE_CUT_UNKNOWN.replace('{version}', params.version))
}

export default class TddReporter implements Reporter {
	private vitest: Vitest | undefined

	onInit(vitest: Vitest): void {
		this.vitest = vitest
		for (const project of vitest.projects)
			Object.assign(project.config, titleCutOf({ config: project.config, version: vitest.version }))
	}

	onTestRunEnd(
		testModules: ReadonlyArray<TestModule>,
		unhandledErrors: ReadonlyArray<RunnerError>,
	): void {
		const path = process.env.DIALECTE_TDD_REPORT
		if (!path) return
		const ignored = this.vitest?.config.dangerouslyIgnoreUnhandledErrors === true
		const unhandled = ignored ? [] : unhandledErrors.map(reportUnhandledError)
		const modules = testModules.map((testModule) => reportModule({ testModule, unhandled }))
		writeFileSync(path, JSON.stringify(modules))
	}
}

/** A module of the run; `unhandled` are the run's errors vitest does not surely give to one file. */
function reportModule(params: {
	testModule: TestModule
	unhandled: readonly OutsideError[]
}): ReportedModule {
	const { testModule, unhandled } = params
	const outsideErrors = [
		...[...testModule.children.allSuites()].flatMap((suite) =>
			reportSuiteErrors({ file: testModule.moduleId, suite }),
		),
		...unhandled,
	]
	return {
		file: testModule.moduleId,
		runner: 'vitest',
		errors: testModule.errors().map(reportError),
		cases: [...testModule.children.allTests()].map(function reportCase(testCase) {
			const result = testCase.result()
			return {
				name: testCase.fullName,
				state: result.state,
				// the mode at collection, before any hook: a case under a hook that threw keeps `run`
				...(result.state === 'skipped' &&
					VITEST_SKIPPED_MODES.includes(testCase.options.mode) && { skipShown: true as const }),
				project: testCase.project.name,
				...(testCase.location && { location: testCase.location }),
				errors: (result.errors ?? []).map(reportError),
			}
		}),
		...(outsideErrors.length > 0 && { outsideErrors }),
	}
}

/** The errors of a suite's own hooks, each at `<file> [<project>] > <suite full name>`. */
function reportSuiteErrors(params: { file: string; suite: TestSuite }): OutsideError[] {
	const { file, suite } = params
	const project = suite.project.name ? ` [${suite.project.name}]` : ''
	const where = `${file}${project} > ${suite.fullName}`
	return suite.errors().map((error) => ({ where, error: reportError(error) }))
}

/** An unhandled error of the run, at its kind. */
function reportUnhandledError(error: RunnerError): OutsideError {
	return { where: error.type ?? 'Unhandled Error', error: reportError(error) }
}

function reportError(error: RunnerError): ReportedError {
	const failedMatcher = failedMatcherOf(error)
	return {
		...(error.name && { name: textOf(error.name) }),
		...(typeof error.code === 'string' && { code: error.code }),
		message: boundedMessage(textOf(error.message ?? '')),
		frames: framesOf(error),
		...(failedMatcher && { failedMatcher }),
	}
}

/**
 * A field of a thrown value as text: vitest keeps it raw, so a rejected `{ message: { x: 1 } }` holds no string.
 * A value JSON cannot write (a cycle, a `bigint`) is named as unprintable.
 */
function textOf(value: unknown): string {
	if (typeof value === 'string') return value
	try {
		return JSON.stringify(value) ?? UNPRINTABLE_VALUE
	} catch {
		return UNPRINTABLE_VALUE
	}
}

/** The error's parsed frames; a thrown value's own `stacks` that is no list of frames holds none. */
function framesOf(error: RunnerError): ReportedError['frames'] {
	if (!Array.isArray(error.stacks)) return []
	const frames: NonNullable<RunnerError['stacks']> = error.stacks
	return frames
		.filter((frame) => typeof frame?.file === 'string')
		.map((frame) => ({ file: frame.file, line: frame.line, column: frame.column }))
}

/**
 * The matcher vitest says answered "no", read from the error itself, never its cause; undefined for an error that
 * names none.
 */
function failedMatcherOf(error: RunnerError): string | undefined {
	const context = error.__vitest_error_context__
	if (typeof context !== 'object' || context === null || !('assertionName' in context))
		return undefined
	const { assertionName } = context
	return typeof assertionName === 'string' && assertionName !== '' ? assertionName : undefined
}

/** A message cut at `REPORTED_MESSAGE_LIMIT` characters, the rest counted; a shorter one whole. */
function boundedMessage(message: string): string {
	if (message.length <= REPORTED_MESSAGE_LIMIT) return message
	return `${message.slice(0, REPORTED_MESSAGE_LIMIT)} … (${message.length - REPORTED_MESSAGE_LIMIT} more characters)`
}
