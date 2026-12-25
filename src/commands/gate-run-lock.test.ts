/**
 * The gate modes hold the run lock of the tree they judge: `--fast`, `--full` and `--release` started while another run
 * holds it are refused before any step runs. `gate --hook` and `gate --commit-msg` run inside every `git commit` and
 * never take it: a commit during a background run is judged and lands. The run in progress is a real second process
 * that takes the `run.lock` of the folder the verb keys its lock on.
 */
import { join } from 'node:path'

import { declaredLot, judge, refusedOf, viewOf } from '../../test/commit-msg-judge.ts'
import { createHookPackage, runHookIn } from '../../test/gate-hook.ts'
import { readRecordFile } from '../../test/gate-records.ts'
import {
	FAST_RECORD_FILE,
	FULL_RECORD_FILE,
	SCRATCH_REPOSITORY_TIMEOUT,
} from '../../test/scratch-checks.constants.ts'
import {
	countRuns,
	countingStep,
	createCounter,
	createGatePackage,
	runGateIn,
} from '../../test/scratch-checks.ts'
import { busyTailOf, holdRunLock } from '../../test/two-writers.ts'
import { lockFolderOf } from '../lib/store/lock-folder.ts'

import { describe, expect, it } from 'vitest'

/** Where a plain checkout keys its run lock: the folder its records live in. */
function lockFolderOfCheckout(root: string): string {
	return lockFolderOf({ worktree: root, record: join(root, 'package.json') })
}

const MODES = [
	{ mode: '--fast', record: FAST_RECORD_FILE },
	{ mode: '--full', record: FULL_RECORD_FILE },
] as const

describe('gate under the run lock', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each(MODES)(
		'gate $mode started while another run holds the tree (runModeGate) → exit 1 with the busy line, no step run, no record',
		async ({ mode, record }) => {
			const counter = createCounter()
			const steps = [countingStep({ counter })]
			const root = createGatePackage({
				fast: steps,
				full: steps,
				files: { 'src/a.ts': 'export {}\n' },
			})
			const held = holdRunLock({ lockFolder: lockFolderOfCheckout(root) })
			await held.ready
			const holder = held.holder()

			const result = await runGateIn({ cwd: root, argv: [mode] })
			await held.release()

			expect({
				exitCode: result.exitCode,
				busy: result.output.includes(
					busyTailOf({ pid: holder.pid ?? 0, started: holder.started ?? '' }),
				),
				stepRuns: countRuns(counter),
				record: readRecordFile({ root, name: record }),
			}).toEqual({ exitCode: 1, busy: true, stepRuns: 0, record: undefined })
		},
	)

	it('gate --fast --json started while another run holds the tree → exit 1 and the shared refusal document: error holds the busy line, next null', async () => {
		const counter = createCounter()
		const steps = [countingStep({ counter })]
		const root = createGatePackage({
			fast: steps,
			full: steps,
			files: { 'src/a.ts': 'export {}\n' },
		})
		const held = holdRunLock({ lockFolder: lockFolderOfCheckout(root) })
		await held.ready
		const holder = held.holder()

		const result = await runGateIn({ cwd: root, argv: ['--fast', '--json'] })
		await held.release()

		let document: unknown = result.output
		try {
			document = JSON.parse(result.output)
		} catch {
			// not JSON: the case fails on its assertion below
		}
		expect({ exitCode: result.exitCode, document }).toMatchObject({
			exitCode: 1,
			document: {
				error: expect.stringContaining(
					busyTailOf({ pid: holder.pid ?? 0, started: holder.started ?? '' }),
				),
				next: null,
			},
		})
	})

	it('gate --hook while another run holds the tree → runs its steps and exits 0', async () => {
		const hookPackage = createHookPackage()
		const held = holdRunLock({ lockFolder: lockFolderOfCheckout(hookPackage.root) })
		await held.ready

		const result = await runHookIn({ cwd: hookPackage.root })
		await held.release()

		expect({
			exitCode: result.exitCode,
			stepRuns: [countRuns(hookPackage.checkCounter), countRuns(hookPackage.testCounter)],
		}).toEqual({ exitCode: 0, stepRuns: [1, 1] })
	})

	it('gate --commit-msg while another run holds the lot → judges the message: a wrong title gets the title refusal, not the busy line', async () => {
		const lot = declaredLot()
		const held = holdRunLock({ lockFolder: lot.lotFolder })
		await held.ready

		const result = await judge({ cwd: lot.worktree, text: 'feat: other\n' }).then(viewOf)
		await held.release()

		expect(result).toEqual({
			exitCode: 1,
			output: refusedOf({
				title: 'feat: other',
				mode: 'strip',
				why: "git's default with an editor (GIT_EDITOR not ':')",
			}),
		})
	})
})
