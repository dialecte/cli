/** The runs of a lot: each `tdd red` and `tdd green` of its own worktree kept whole, one file per run. */
import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { ownLotFolderOf } from '../design/design-gate.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackagePrefix } from '../package-path.ts'
import { createSystemClock } from '../progress/system-clock.ts'
import { publishOnce } from '../store/publish.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import {
	TDD_RUN_FILE_PATTERN,
	TDD_RUN_FILE_SUFFIX,
	TDD_RUN_NOT_RECORDED,
	TDD_RUN_SCHEMA,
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
	const lotFolder = ownLotFolderOf({ cwd })
	if (lotFolder === undefined) return result
	try {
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
		const cause = error instanceof Error ? error.message : String(error)
		warn(fillMessage({ template: TDD_RUN_NOT_RECORDED, values: { cause } }))
	}
	return result
}

function warnOnStandardError(line: string): void {
	process.stderr.write(`${line}\n`)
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
