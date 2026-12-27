/**
 * `tdd red` and `tdd green` on a file whose every case a run-time condition skips: the refusal names the run-time
 * reason and the file is never frozen; where the condition holds the cases run and the file is frozen; a green run
 * where it does not hold refuses again.
 */
import {
	EXPECTED_SKIPPED_AT_RUN_REASON,
	RUN_SKIP_CASE_NAMES,
	RUN_SKIP_CONFIG,
	RUN_SKIP_CONFIG_TEXT,
	RUN_SKIP_EDITED_TEXT,
	RUN_SKIP_FILE,
	RUN_SKIP_TEXT,
	RUN_SKIP_VARIABLE,
} from '../../test/run-time-skip.constants.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddFreeze } from '../lib/tdd/tdd.types.ts'

const NOW = new Date('2026-12-25T12:00:00.000Z')

/** One command of a row: the variable set or unset for it, and the `tdd` subcommand. */
type Step = { variableSet: boolean; subcommand: 'red' | 'green' }

/** What a row asserts of its last command: the exit code, its refusal lines, its case lines, the file's freezes. */
type Outcome = { exitCode: number; refused: string[]; cases: string[]; freezes: number }

const REFUSAL_LINE = `refused  ${RUN_SKIP_FILE}  ${EXPECTED_SKIPPED_AT_RUN_REASON}`
const UNCHANGED_LINES = RUN_SKIP_CASE_NAMES.map((name) => `unchanged  ${RUN_SKIP_FILE}::${name}`)

/** The package: the gated file committed, its helper's type edited in the working tree. */
function editedPackage(): string {
	const root = createVitestPackage({
		files: { [RUN_SKIP_CONFIG]: RUN_SKIP_CONFIG_TEXT, [RUN_SKIP_FILE]: RUN_SKIP_TEXT },
	})
	writeFiles({ root, files: { [RUN_SKIP_FILE]: RUN_SKIP_EDITED_TEXT } })
	return root
}

/** The freeze entries of the ledger naming the file. */
function freezesNaming(root: string): TddFreeze[] {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries.filter(
		(entry): entry is TddFreeze => entry.kind === 'freeze' && RUN_SKIP_FILE in entry.files,
	)
}

/** The steps in order in a fresh package; the outcome of the last one. */
async function outcomeOf(steps: readonly Step[]): Promise<Outcome> {
	const root = editedPackage()
	let last: Awaited<ReturnType<typeof runTdd>> | undefined
	for (const step of steps) {
		vi.unstubAllEnvs()
		if (step.variableSet) vi.stubEnv(RUN_SKIP_VARIABLE, '1')
		// under an assertion: what a run throws fails the case on it
		await expect(
			(async () => {
				last = await runTdd({ cwd: root, argv: [step.subcommand], now: () => NOW })
			})(),
		).resolves.toBeUndefined()
	}
	if (!last) throw new Error('no step')
	const lines = last.output.split('\n')
	return {
		exitCode: last.exitCode,
		refused: lines.filter((line) => line.startsWith('refused  ')),
		cases: lines.filter((line) => line.startsWith('unchanged  ')),
		freezes: freezesNaming(root).length,
	}
}

const ROWS: { id: string; title: string; steps: Step[]; expected: Outcome }[] = [
	{
		id: 'R1',
		title:
			'the gated file edited outside its calls, the variable unset, tdd red → exit 1, the run-time reason, nothing frozen',
		steps: [{ variableSet: false, subcommand: 'red' }],
		expected: { exitCode: 1, refused: [REFUSAL_LINE], cases: [], freezes: 0 },
	},
	// R2 asserts the ledger's freeze entry (`freezes: 1`), stronger than the summary's `frozen:` line
	{
		id: 'R2',
		title:
			'the same package, the variable set, tdd red → exit 0, both cases unchanged, the file frozen',
		steps: [{ variableSet: true, subcommand: 'red' }],
		expected: { exitCode: 0, refused: [], cases: UNCHANGED_LINES, freezes: 1 },
	},
	{
		id: 'R3',
		title:
			'that frozen red, then the variable unset, tdd green → exit 1, the run-time reason again',
		steps: [
			{ variableSet: true, subcommand: 'red' },
			{ variableSet: false, subcommand: 'green' },
		],
		expected: { exitCode: 1, refused: [REFUSAL_LINE], cases: [], freezes: 1 },
	},
]

describe(
	'tdd and a file whose every case a run-time condition skips',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		afterEach(() => {
			vi.unstubAllEnvs()
		})

		it.each(ROWS)('$id: $title', async ({ steps, expected }) => {
			const outcome = await outcomeOf(steps)

			expect(outcome).toEqual(expected)
		})
	},
)
