/**
 * What the runners share: a run of a runner's process (vitest, node --test) through the cli's reporter, which
 * writes what the run saw to a file of a fresh folder (`DIALECTE_TDD_REPORT`). The run goes through `runChild`:
 * stdin closed, and stopped as stalled when it prints nothing and its processes gain no CPU for `stallAfter`; past
 * `timeoutMs`, its process group is killed. A run that wrote no report, or whose exit its report does not explain
 * (`exitFailureOf`), answers a failure naming its runner, with the last lines it printed.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { childLinesOf } from '../print/relayed.ts'
import { formatDuration } from '../progress/format-duration.ts'
import { runChild } from '../progress/run-child.ts'
import { stallReason } from '../progress/stall-reason.ts'
import { createSystemClock } from '../progress/system-clock.ts'
import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import { createRunBound } from './run-bound.ts'
import { exitFailureOf } from './runner-exit.ts'
import {
	CASE_NAME_SEPARATOR,
	QUOTE_CLASSES,
	REPORT_ENVIRONMENT_VARIABLE,
	REPORT_LINE_SEPARATOR,
	REPORTING_RUN_FOLDER_PREFIX,
	RUN_OUTPUT_TAIL_LINES,
} from './tdd.constants.ts'

import type { ReportedModule, ReportingRun, TestRunFailure } from './tdd.types.ts'

/** Runs the runner's process once and answers the modules its reporter wrote, or why it could not. */
export async function runReportingChild(
	params: ReportingRun,
): Promise<ReportedModule[] | TestRunFailure> {
	const { runner, run } = params
	const folder = makeScratchFolder({ purpose: REPORTING_RUN_FOLDER_PREFIX, cwd: run.root })
	const reportPath = join(folder, 'report.json')
	const inputs = writtenInputs({ folder, inputs: params.inputs })
	const clock = run.clock ?? createSystemClock()
	// past the bound, the whole group is stopped: the run settles with what it printed
	const bound = createRunBound({
		clock,
		...(run.timeoutMs !== undefined && { timeoutMs: run.timeoutMs }),
		kill: killGroup,
	})
	let endedBySignal = false
	/** The process ended: a `null` code is a signal's, which the settled exit code no longer tells. */
	function noteExit(code: number | null): void {
		bound.exited()
		if (code === null) endedBySignal = true
	}
	try {
		const execution = await runChild({
			onProcessGroup: bound.arm,
			onExit: noteExit,
			command: params.command,
			args: params.args,
			cwd: params.cwd ?? run.root,
			environment: {
				...params.environment,
				...(run.temporaryFolder !== undefined && { TMPDIR: run.temporaryFolder }),
				...inputs,
				[REPORT_ENVIRONMENT_VARIABLE]: reportPath,
			},
			...(params.unset && { unset: params.unset }),
			clock,
			watchdog: run.watchdog,
		})
		const tail = tailLinesOf(execution.output)
		const stopped = bound.timedOut() || execution.stalled !== undefined
		if (stopped || !existsSync(reportPath))
			tellUnjudgedEnd({ run, signalled: endedBySignal && !stopped })
		if (bound.timedOut())
			return {
				failure: `${runner} ran past its bound of ${formatDuration(run.timeoutMs ?? 0)}: stopped`,
				tail,
				timedOut: true,
			}
		if (execution.stalled)
			return {
				failure: `${runner} ${stallReason({ watchdog: run.watchdog })}; its processes, killed: ${oneLineReport(execution.stalled.report)}`,
				tail,
			}
		if (!existsSync(reportPath))
			return { failure: `${runner} wrote no report (exit ${execution.exitCode ?? 'none'}):`, tail }
		return judgedReport({
			run: params,
			reportPath,
			exit: endedBySignal ? null : (execution.exitCode ?? null),
			tail,
		})
	} finally {
		bound.disarm()
		rmSync(folder, { recursive: true, force: true })
	}
}

/** Tells the end of a process that leaves no report to judge: stopped by the cli, or nothing written. */
function tellUnjudgedEnd(params: { run: ReportingRun['run']; signalled: boolean }): void {
	const { run, signalled } = params
	run.onRunnerEnd?.({ files: run.files, end: signalled ? 'signal' : 'failed', modules: [] })
}

/** Each input as a JSON file beside the report: the variable that names it, with the file's path. */
function writtenInputs(params: {
	folder: string
	inputs: ReportingRun['inputs']
}): Record<string, string> {
	return Object.fromEntries(
		Object.entries(params.inputs ?? {}).map(([variable, value], index) => {
			const path = join(params.folder, `input-${index}.json`)
			writeFileSync(path, JSON.stringify(value))
			return [variable, path]
		}),
	)
}

/** The modules the run's reporter wrote, or why its exit makes it a failed run all the same. */
function judgedReport(params: {
	run: ReportingRun
	reportPath: string
	exit: number | null
	tail: readonly string[]
}): ReportedModule[] | TestRunFailure {
	const { run, exit, tail } = params
	const report = readReport({ path: params.reportPath, signalled: exit === null })
	const refusesOutsideErrors = run.run.refusesOutsideErrors === true
	const failure = exitFailureOf({ runner: run.runner, exit, report, tail, refusesOutsideErrors })
	const failedEnd = exit === null ? 'signal' : 'failed'
	run.run.onRunnerEnd?.({
		files: run.run.files,
		end: failure === undefined ? 'reported' : failedEnd,
		modules: report,
	})
	return failure ?? report
}

/**
 * The report the run wrote. A signal may have cut it mid-write: a signalled run's report that does not parse holds
 * no module, so the signal is what the run answers.
 */
function readReport(params: { path: string; signalled: boolean }): ReportedModule[] {
	const text = readFileSync(params.path, 'utf8')
	try {
		return JSON.parse(text) as ReportedModule[]
	} catch (error) {
		if (params.signalled) return []
		throw error
	}
}

/**
 * A runner's name filter (vitest `-t`, node `--test-name-pattern`) matches the titles joined with spaces: the exact
 * names, nothing else. Each separator of a full name matches a space or the separator itself, so a title that holds the
 * separator (`a > b` as one title) still matches its own full name. A quote matches its whole fold group.
 */
export function namePattern(names: readonly string[]): string {
	const separator = `(?: |${escapedPattern(CASE_NAME_SEPARATOR)})`
	const alternatives = names.map((name) =>
		name.split(CASE_NAME_SEPARATOR).map(escapedPattern).join(separator),
	)
	return `^(?:${alternatives.join('|')})$`
}

/**
 * `text` as a regular expression that matches it literally, each quote as the class of its fold group
 * (`QUOTE_CLASSES`): a name typed with curly quotes still matches the title written with straight ones.
 */
function escapedPattern(text: string): string {
	return [...text]
		.map((char) => QUOTE_CLASSES.get(char) ?? char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
		.join('')
}

/** A reporter next to the bundled cli (`<name>.js`), or next to this file in the sources (`<name>.ts`). */
export function reporterPath(fileNames: readonly string[]): string {
	const folder = dirname(fileURLToPath(import.meta.url))
	const found = fileNames.map((name) => join(folder, name)).find((path) => existsSync(path))
	if (!found) throw new Error(`the tdd reporter ${fileNames[0]} is missing next to ${folder}`)
	return found
}

/** The last lines the runner printed, as it printed them: they are relayed, their colours kept. */
function tailLinesOf(output: string): string[] {
	const text = output.trimEnd()
	return text === '' ? [] : childLinesOf(text).slice(-RUN_OUTPUT_TAIL_LINES)
}

/** The report of the killed processes, one line per process folded into the one line of the failure. */
function oneLineReport(report: string): string {
	return childLinesOf(report)
		.map((line) => line.trim())
		.filter(Boolean)
		.join(REPORT_LINE_SEPARATOR)
}

/** Stops the run's process group (the child is its leader); a group already gone is no error. */
function killGroup(pid: number): void {
	try {
		process.kill(-pid, 'SIGKILL')
	} catch {
		// the group ended on its own
	}
}
