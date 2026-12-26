/**
 * The vitest reporter `dialecte tdd` runs a package's tests with: at the end of the run it writes every test
 * file it saw - its collection errors, and each case with its full name, state, project, location and
 * errors (name, message, parsed frames, the matcher that answered "no") - as JSON to the file
 * `DIALECTE_TDD_REPORT` names. At the start of the run it keeps every project's case titles whole. Loaded by
 * vitest from the cli's own folder: it imports nothing at run time but node's file system (its constants file is
 * bundled into it).
 */
import { writeFileSync } from 'node:fs'

import { REPORTED_MESSAGE_LIMIT, TITLE_CUT_UNKNOWN } from './tdd-reporter.constants.ts'

import type {
	ReportedError,
	ReportedModule,
	RunnerError,
	TitleCut,
	TitleCutConfig,
} from './tdd.types.ts'
import type { Reporter, TestModule, Vitest } from 'vitest/node'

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
	onInit(vitest: Vitest): void {
		for (const project of vitest.projects)
			Object.assign(project.config, titleCutOf({ config: project.config, version: vitest.version }))
	}

	onTestRunEnd(testModules: ReadonlyArray<TestModule>): void {
		const path = process.env.DIALECTE_TDD_REPORT
		if (!path) return
		writeFileSync(path, JSON.stringify(testModules.map(reportModule)))
	}
}

function reportModule(testModule: TestModule): ReportedModule {
	return {
		file: testModule.moduleId,
		runner: 'vitest',
		errors: testModule.errors().map(reportError),
		cases: [...testModule.children.allTests()].map(function reportCase(testCase) {
			const result = testCase.result()
			return {
				name: testCase.fullName,
				state: result.state,
				project: testCase.project.name,
				...(testCase.location && { location: testCase.location }),
				errors: (result.errors ?? []).map(reportError),
			}
		}),
	}
}

function reportError(error: RunnerError): ReportedError {
	const failedMatcher = failedMatcherOf(error)
	return {
		...(error.name && { name: error.name }),
		...(typeof error.code === 'string' && { code: error.code }),
		message: boundedMessage(error.message ?? ''),
		frames: (error.stacks ?? []).map((frame) => ({
			file: frame.file,
			line: frame.line,
			column: frame.column,
		})),
		...(failedMatcher && { failedMatcher }),
	}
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
