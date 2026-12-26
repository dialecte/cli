/** A run's exit judged with its report: an exit that says "failed" while the report does not is a failed run. */
import {
	CLEAN_EXITS,
	ENDED_BY_SIGNAL,
	ERROR_OUTSIDE_CASES_EXIT,
	FAILED_CASE_LINE,
	FAILED_TESTS_EXIT,
	NOT_THE_FAILED_TESTS_EXIT,
	UNEXPLAINED_EXIT,
} from './runner-exit.constants.ts'

import type {
	OutsideError,
	ReportedError,
	ReportedModule,
	TestRunFailure,
	TestRunner,
} from './tdd.types.ts'

/** Why a run that wrote its report is still a failed run, with what to show; undefined when its exit is clean or explained. */
export function exitFailureOf(params: {
	runner: TestRunner
	/** The process's exit code; `null` when a signal ended it. */
	exit: number | null
	/** What the reporter wrote: a run's modules, or the project probe's own report. */
	report: unknown
	/** The last lines the runner printed. */
	tail: readonly string[]
	/** A green: an error outside the cases fails the run even beside a failed case. */
	refusesOutsideErrors: boolean
}): TestRunFailure | undefined {
	const { runner, exit, report, tail } = params
	if (exit !== null && CLEAN_EXITS[runner].includes(exit)) return undefined
	// the probe's report is no list: it explains nothing
	const modules = Array.isArray(report) ? (report as ReportedModule[]) : []
	const outside = modules.flatMap(outsideErrorsOf)
	const reason = reasonOf({
		exit,
		modules,
		refusesOutside: params.refusesOutsideErrors && outside.length > 0,
	})
	if (reason === undefined) return undefined
	return {
		failure: reason.replace('{runner}', runner).replace('{exit}', String(exit)),
		tail: [...new Set(outside.map(errorLine)), ...modules.flatMap(failedCaseLines), ...tail],
	}
}

/** The text of the first rule an exit that is not clean breaks; undefined when the report explains it. */
function reasonOf(params: {
	exit: number | null
	modules: readonly ReportedModule[]
	refusesOutside: boolean
}): string | undefined {
	if (params.exit === null) return ENDED_BY_SIGNAL
	if (params.exit !== FAILED_TESTS_EXIT) return NOT_THE_FAILED_TESTS_EXIT
	if (!params.modules.some(explainsFailedExit)) return UNEXPLAINED_EXIT
	return params.refusesOutside ? ERROR_OUTSIDE_CASES_EXIT : undefined
}

/** A failed case, or a file that could not load (an error and no case). */
function explainsFailedExit(module: ReportedModule): boolean {
	if (module.cases.length === 0) return module.errors.length > 0
	return module.cases.some((testCase) => testCase.state === 'failed')
}

/** The errors no case holds: the reported ones, and those of a file that has cases. */
function outsideErrorsOf(module: ReportedModule): OutsideError[] {
	const where = fileLabel(module)
	const ofFile = module.cases.length ? module.errors.map((error) => ({ where, error })) : []
	return [...ofFile, ...(module.outsideErrors ?? [])]
}

/** The file, with the project its cases name when they name one. */
function fileLabel(module: ReportedModule): string {
	const project = module.cases.find((testCase) => testCase.project)?.project
	return project ? `${module.file} [${project}]` : module.file
}

/** `<where>: <name>: <message> (<frame file>:<line>)`, without what the error does not have. */
function errorLine({ where, error }: OutsideError): string {
	const name = error.name ? `${error.name}: ` : ''
	const frame = error.frames[0]
	const at = frame ? ` (${frame.file}:${frame.line})` : ''
	return `${where}: ${name}${firstMessageLine(error)}${at}`
}

/** A line per failed case of the file, so that a refused green still says what else fails. */
function failedCaseLines(module: ReportedModule): string[] {
	return module.cases
		.filter((testCase) => testCase.state === 'failed')
		.map((testCase) => {
			const line = FAILED_CASE_LINE.replace('{file}', () => module.file).replace(
				'{case}',
				() => testCase.name,
			)
			const [error] = testCase.errors
			return error ? `${line}: ${firstMessageLine(error)}` : line
		})
}

function firstMessageLine(error: ReportedError): string {
	return error.message.split('\n', 1)[0] ?? ''
}
