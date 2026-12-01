/**
 * `dialecte tdd red` and `tdd green` with a folder git lists as one entry (an untracked nested repository) among the
 * production paths: refused, exit 2, the refusal on standard error and no crash trace; the step's recorder ended with
 * that exit, and nothing recorded as a red or a green.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runCliProcess } from '../../test/forged-cli-run.ts'
import { initializeRepository } from '../../test/scratch-repository.ts'
import { ledgerKindsOf } from '../../test/step-events-ledger.ts'
import { eventsOfStep } from '../../test/step-events-lot.ts'
import { ADD_CODE, ADD_FILE } from '../../test/step-events-tdd.constants.ts'
import { createTddLot } from '../../test/step-events-tdd.ts'
import { HELPER_SCENARIO_TIMEOUT, STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StepLot } from '../../test/step-events-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The refusal of the nested repository `src/nested` as a line of standard error, with or without its trailing slash. */
const NESTED_REFUSAL_LINE =
	/^src\/nested\/? is a folder git lists as one entry \(a nested repository\); tdd hashes files and links only: add it to \.git\/info\/exclude or remove it$/m

/** A line of a stack trace: a crash, never a refusal. */
const STACK_FRAME_LINE = /^\s+at .+/m

/** An untracked nested repository at `src/nested` in the lot's worktree, among its production paths. */
function addNestedRepository(lot: StepLot): void {
	initializeRepository({
		root: join(lot.worktree, 'src', 'nested'),
		files: { 'index.ts': 'export {}\n' },
	})
}

/** `dialecte tdd <argv>` run as the cli process in the lot's worktree, killed past its time bound. */
function tddProcess(params: { lot: StepLot; argv: string[] }) {
	return runCliProcess({
		argv: ['tdd', ...params.argv],
		cwd: params.lot.worktree,
		timeout: STORE_CASE_TIMEOUT,
	})
}

/** `tdd <step>` run in the lot's worktree, then what it printed, how its step ended and what the ledger holds. */
async function tddRunOf(params: { lot: StepLot; step: 'red' | 'green' }) {
	const run = await tddProcess({ lot: params.lot, argv: [params.step] })
	const events = eventsOfStep({ lot: params.lot, step: `tdd-${params.step}` })
	return {
		exitCode: run.exitCode,
		timedOut: run.timedOut,
		refusalOnStandardOutput: NESTED_REFUSAL_LINE.test(run.stdout),
		refusal: NESTED_REFUSAL_LINE.test(run.stderr),
		trace: STACK_FRAME_LINE.test(run.stderr),
		kinds: events.map((event) => event.kind),
		endExit: events[1]?.exit,
		ledger: ledgerKindsOf(params.lot.worktree),
	}
}

describe(
	'tdd red and green: a folder among the production paths',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		it('tdd red with an untracked nested repository → exit 2, the folder refusal on standard error, none on standard output, no stack trace; the tdd-red step ended with exit 2, no red recorded', async () => {
			const lot = createTddLot()
			addNestedRepository(lot)

			const run = await tddRunOf({ lot, step: 'red' })

			expect(run).toEqual({
				exitCode: 2,
				timedOut: false,
				refusalOnStandardOutput: false,
				refusal: true,
				trace: false,
				kinds: ['step.start', 'step.end'],
				endExit: 2,
				ledger: [],
			})
		})

		it('tdd green after a red, the code written, then an untracked nested repository → exit 2, the folder refusal on standard error, no stack trace; the tdd-green step ended with exit 2, the ledger as the red left it, no green recorded', async () => {
			const lot = createTddLot()
			const red = await tddProcess({ lot, argv: ['red'] })
			const ledgerAfterRed = ledgerKindsOf(lot.worktree)
			writeFileSync(join(lot.worktree, ADD_FILE), ADD_CODE)
			addNestedRepository(lot)

			const green = await tddRunOf({ lot, step: 'green' })

			expect({ red: red.exitCode, ...green }).toEqual({
				red: 0,
				exitCode: 2,
				timedOut: false,
				refusalOnStandardOutput: false,
				refusal: true,
				trace: false,
				kinds: ['step.start', 'step.end'],
				endExit: 2,
				ledger: ledgerAfterRed,
			})
		})
	},
)
