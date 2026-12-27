/** The runs of a lot: each `tdd red` and `tdd green` of its own worktree kept whole, one file per run. */
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { resultOf } from '../command-result.ts'
import { hasFlag } from '../config.ts'
import { ownLotFolderOf } from '../design/design-gate.ts'
import { errorTextOf } from '../error-reason.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackagePrefix } from '../package-path.ts'
import { jsonOf, printLines } from '../print/print.ts'
import { formatDuration } from '../progress/format-duration.ts'
import { createSystemClock } from '../progress/system-clock.ts'
import { publishOnce } from '../store/publish.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import {
	TDD_RUN_FILE_PATTERN,
	TDD_RUN_FILE_SUFFIX,
	TDD_RUN_NOT_RECORDED,
	TDD_RUN_SCHEMA,
	TDD_LOG_NO_RUN,
	TDD_LOG_OUTSIDE_LOT,
	TDD_LOG_PACKAGE,
	TDD_LOG_RUN_LINE,
	TDD_LOG_STEP_LINE,
	TDD_LOG_UNKNOWN_RUN,
} from './tdd-runs.constants.ts'

import type { TddRunParams } from '../../commands/tdd.types.ts'
import type { CommandResult } from '../command-result.types.ts'
import type { TddRunRecord, TddRunStep, TddRunSteps } from './tdd-runs.types.ts'

/** `run`'s result, untouched, its record written when `cwd` is a lot's own worktree; a failed write is one warning. */
export async function recordedTddRun(params: {
	params: TddRunParams
	verb: TddRunRecord['verb']
	run: (steps: Required<TddRunSteps>) => Promise<CommandResult>
}): Promise<CommandResult> {
	const { cwd, argv, now, warn = warnOnStandardError } = params.params
	const clock = createSystemClock()
	const at = now().toISOString()
	const startedAt = clock.now()
	const steps: TddRunStep[] = []
	function gatherStep(step: TddRunStep): void {
		steps.push(step)
	}
	const result = await params.run({ onStep: gatherStep })
	try {
		const lotFolder = ownLotFolderOf({ cwd })
		if (lotFolder === undefined) return result
		writeRun({
			lotFolder,
			record: {
				schema: TDD_RUN_SCHEMA,
				package: readPackagePrefix({ root: cwd }),
				verb: params.verb,
				argv,
				at,
				durationMs: clock.now() - startedAt,
				exit: result.exitCode,
				steps,
				output: result.output.split('\n'),
			},
		})
	} catch (error) {
		const cause = errorTextOf(error)
		warn(fillMessage({ template: TDD_RUN_NOT_RECORDED, values: { cause } }))
	}
	return result
}

function warnOnStandardError(line: string): void {
	printLines({ stream: 'stderr', lines: [line] })
}

/** Published under the first free number after the newest: a number taken meanwhile gives the next one. */
function writeRun(params: { lotFolder: string; record: Omit<TddRunRecord, 'run'> }): void {
	const folder = join(params.lotFolder, STORE_FILES.tddRuns)
	mkdirSync(folder, { recursive: true })
	let run = Math.max(0, ...runNumbersIn(folder))
	let published = false
	while (!published) {
		run++
		published = publishOnce({
			path: join(folder, `${run}${TDD_RUN_FILE_SUFFIX}`),
			text: `${JSON.stringify({ ...params.record, run })}\n`,
			readOnly: false,
		})
	}
}

function runNumbersIn(folder: string): number[] {
	return readdirSync(folder).flatMap(function numberOf(name) {
		const number = TDD_RUN_FILE_PATTERN.exec(name)?.[1]
		return number === undefined ? [] : [Number(number)]
	})
}

/** `tdd log [<run>] [--json]`: the lot's runs, one line each; with a run, its steps then its output. */
export function tddLogResultOf(params: {
	cwd: string
	argv: string[]
	/** The words after `log`. */
	words: string[]
}): CommandResult {
	const { cwd, argv, words } = params
	const lotFolder = ownLotFolderOf({ cwd })
	if (lotFolder === undefined) return resultOf({ exitCode: 2, lines: [TDD_LOG_OUTSIDE_LOT] })
	const json = hasFlag(argv, 'json')
	const runs = readRuns(join(lotFolder, STORE_FILES.tddRuns))
	if (words.length === 0) return runListResultOf({ runs, json })
	const word = words.join(' ')
	const run = runs.find((record) => String(record.run) === word)
	if (run === undefined) {
		const line = fillMessage({ template: TDD_LOG_UNKNOWN_RUN, values: { run: word } })
		return resultOf({ exitCode: 2, lines: [line] })
	}
	if (json) return { exitCode: 0, output: jsonOf({ schema: TDD_RUN_SCHEMA, run }) }
	return resultOf({ exitCode: 0, lines: [...run.steps.map(stepLineOf), ...run.output] })
}

function runListResultOf(params: { runs: TddRunRecord[]; json: boolean }): CommandResult {
	const { runs, json } = params
	if (json) {
		const listed = runs.map(function withoutOutput({ output: _output, ...record }) {
			return record
		})
		return { exitCode: 0, output: jsonOf({ schema: TDD_RUN_SCHEMA, runs: listed }) }
	}
	const lines = runs.length === 0 ? [TDD_LOG_NO_RUN] : runs.map(runLineOf)
	return resultOf({ exitCode: 0, lines })
}

/** The records of the folder, oldest first: by number, as numbers. A file that holds no record is skipped. */
function readRuns(folder: string): TddRunRecord[] {
	if (!existsSync(folder)) return []
	return runNumbersIn(folder)
		.sort((first, second) => first - second)
		.flatMap(function readRun(number) {
			const file = join(folder, `${number}${TDD_RUN_FILE_SUFFIX}`)
			try {
				const record: unknown = JSON.parse(readFileSync(file, 'utf8'))
				return isRunRecord(record) ? [record] : []
			} catch {
				return []
			}
		})
}

/** The fields `tdd log` reads: a file of another shape is not a record. */
function isRunRecord(value: unknown): value is TddRunRecord {
	if (typeof value !== 'object' || value === null) return false
	const { run, argv, steps, output } = value as Partial<TddRunRecord>
	return typeof run === 'number' && [argv, steps, output].every((list) => Array.isArray(list))
}

function runLineOf(record: TddRunRecord): string {
	const line = fillMessage({
		template: TDD_LOG_RUN_LINE,
		values: {
			run: String(record.run),
			at: record.at,
			exit: String(record.exit),
			duration: formatDuration(record.durationMs),
			argv: record.argv.join(' '),
		},
	})
	if (record.package === '') return line
	return line + fillMessage({ template: TDD_LOG_PACKAGE, values: { package: record.package } })
}

function stepLineOf(step: TddRunStep): string {
	return fillMessage({
		template: TDD_LOG_STEP_LINE,
		values: {
			name: step.name,
			files: String(step.files),
			duration: formatDuration(step.durationMs),
		},
	})
}
