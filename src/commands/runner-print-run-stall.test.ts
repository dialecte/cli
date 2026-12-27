/**
 * A print run the watchdog stalled ends `stalled` like a run on the agent, never `print-failed`. The child is a fake
 * resolving as `runChild` does once it has killed a silent command. A run cut short, by a throw or an interrupt,
 * still records the time it took.
 */
import { fakePrintAgentOf } from '../factory/runner/__tests__/print-kit.ts'
import { runPrint } from '../factory/runner/fallback/run-print.ts'
import { RUN_BUDGET } from '../factory/runner/run-budget.constants.ts'
import { createSystemClock } from '../lib/progress/system-clock.ts'
import { RESULT_LINE, withPrintRun } from './__tests__/print-run-kit.ts'
import { pickOf, startAndEndOf } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { Clock } from '../factory/runner/runner.types.ts'
import type { RunChild, RunnerDeps } from '../factory/runner/station/station-run.types.ts'

const BOUNDS = { stallMs: 43_210, budget: RUN_BUDGET }
const FLAGS = ['--fallback', 'print', '--json']

type ChildCase = { name: string; output: string; exitCode: number | undefined }

const KILLED: ChildCase = {
	name: 'killed with no output',
	output: '',
	exitCode: undefined,
}
const HELD: ChildCase = {
	name: 'a good result line, its output held open',
	output: `${RESULT_LINE}\n`,
	exitCode: 0,
}

/** A child resolving as stalled; `before` runs while it is still running. */
function stalledChildOf(params: ChildCase & { before?(): void }): RunChild {
	return async () => {
		params.before?.()
		const { output, exitCode } = params
		return { exitCode, output, stalled: { report: 'silent' } }
	}
}

describe('runner run --fallback print: the print command stalled -> the run ends stalled', () => {
	it.each<ChildCase>([KILLED, HELD])(
		'$name -> stalled, exit 11, silentMs the stall bound, verdict failed',
		async (child) => {
			await withPrintRun({
				flags: FLAGS,
				deps: { bounds: BOUNDS, runChild: stalledChildOf(child) },
				check: async (run) => {
					const said = await run.said
					const { end } = startAndEndOf(run.events())

					expect(JSON.parse(said.stdout)).toMatchObject({
						via: 'print',
						outcome: { kind: 'stalled', silentMs: 43_210 },
						exit: 11,
					})
					expect(pickOf({ event: end, keys: ['exit', 'verdict'] })).toEqual({
						exit: 11,
						verdict: 'failed',
					})
					expect(said.exitCode).toBe(1)
				},
			})
		},
	)

	it('stalled and interrupted -> stopped by interrupt, exit 12', async () => {
		let hook: (() => void) | undefined
		const deps: Partial<RunnerDeps> = {
			bounds: BOUNDS,
			onInterrupt: (registered) => {
				hook = registered
				return () => undefined
			},
			runChild: stalledChildOf({ ...KILLED, before: () => hook?.() }),
		}
		await withPrintRun({
			flags: FLAGS,
			deps,
			check: async (run) => {
				const said = await run.said

				expect(JSON.parse(said.stdout)).toMatchObject({
					outcome: { kind: 'stopped', by: 'interrupt' },
					exit: 12,
				})
			},
		})
	})
})

/** A clock that only its child advances, before it does `end`. */
function timedRunOf(params: { milliseconds: number; end(): void }) {
	let now = 10_000
	const clock: Clock = { ...createSystemClock(), now: () => now }
	async function runChild(): ReturnType<RunChild> {
		now += params.milliseconds
		params.end()
		return { exitCode: undefined, output: '' }
	}
	return { clock, runChild }
}

describe('runner run --fallback print: a run cut short -> the end carries the time it took', () => {
	it('the print run thrown out after its start -> failed, 15, duration in seconds', async () => {
		const timed = timedRunOf({
			milliseconds: 2_500,
			end: () => {
				throw new Error('the child broke')
			},
		})
		await withPrintRun({
			deps: timed,
			check: async (run) => {
				await expect(run.said).rejects.toThrow('the child broke')
				const { end } = startAndEndOf(run.events())

				expect(pickOf({ event: end, keys: ['exit', 'verdict', 'duration'] })).toEqual({
					exit: 15,
					verdict: 'failed',
					duration: 2.5,
				})
			},
		})
	})

	it('the print run interrupted -> stopped, 12, duration in seconds', async () => {
		let hook: (() => void) | undefined
		const timed = timedRunOf({ milliseconds: 1_500, end: () => hook?.() })
		await withPrintRun({
			deps: {
				...timed,
				onInterrupt: (registered) => {
					hook = registered
					return () => undefined
				},
			},
			check: async (run) => {
				await run.said
				const { end } = startAndEndOf(run.events())

				expect(pickOf({ event: end, keys: ['exit', 'duration'] })).toEqual({
					exit: 12,
					duration: 1.5,
				})
			},
		})
	})
})

describe('runPrint: the observation and the stall of its child', () => {
	it.each<{
		name: string
		runChild: RunChild
		stalled: { silentMs: number } | undefined
	}>([
		{
			name: 'a stalled child -> stalled with the bound',
			runChild: stalledChildOf(KILLED),
			stalled: { silentMs: 43_210 },
		},
		{
			name: 'a child that ended -> stalled undefined',
			runChild: async () => ({ exitCode: 0, output: `${RESULT_LINE}\n` }),
			stalled: undefined,
		},
	])('$name', async ({ runChild, stalled }) => {
		const print = fakePrintAgentOf({ script: { stdoutLines: [] } })
		try {
			const ran = await runPrint({
				agent: print.agent,
				cwd: process.cwd(),
				words: [],
				prompt: '',
				clock: createSystemClock(),
				bounds: BOUNDS,
				runChild,
			})

			expect(ran).toMatchObject({ observation: { via: 'print' }, stalled })
		} finally {
			print.dispose()
		}
	})
})
