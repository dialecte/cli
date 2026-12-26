/**
 * `runStation` when something fails around the start: a throwing `onStarted`, an end the lot refuses on the way out,
 * and an interrupt as the session opens.
 */
import { existsSync } from 'node:fs'

import { caseEventsOf } from '../../test/lot-station-workspace.ts'
import { END_TURN } from '../factory/runner/__tests__/chat-kit.ts'
import {
	FAKE_ADAPTER_VERSION,
	FAKE_PROTOCOL_VERSION,
	fakeClaudeRowOf,
} from '../factory/runner/__tests__/fake-agent-row.ts'
import { runStation } from '../factory/runner/station/run-station.ts'
import { createSystemClock } from '../lib/progress/system-clock.ts'
import { ackOf, runAddressOf } from './__tests__/relay-case.ts'
import { runnerDepsOf, runnerLotOf } from './__tests__/runner-station-kit.ts'
import {
	allowOf,
	ASKING_TURN,
	endVerbCases,
	heldRequestOf,
	liveReaderOf,
	PATIENT_BOUNDS,
} from './__tests__/runner-verb-run.ts'
import { pickOf, withStationCase } from './__tests__/station-case.ts'
import { turnGateOf } from './__tests__/turn-gate.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { Clock } from '../factory/runner/runner.types.ts'
import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'

afterEach(endVerbCases)

const REFUSED_END = 'the lot keeps this start open: a frozen test file was edited'

/** `deps.station`, except that the lot refuses the end. */
function refusingEndOf(base: RunnerDeps): RunnerDeps['station'] {
	return function station(call) {
		if (call.words[1] === 'end') return { exitCode: 2, lines: [REFUSED_END] }
		return base.station(call)
	}
}

/** Whether a person reading `said` learns that the end was refused, and of which run. */
function readOf(params: { said: readonly string[]; run: string }) {
	const text = params.said.join('\n')
	return {
		isRefusalRead: text.includes(REFUSED_END),
		isRunRead: params.run !== '' && text.includes(params.run),
	}
}

const BOTH_READ = { isRefusalRead: true, isRunRead: true }

/** The system clock, whose `setTimeout` throws once after `arm`. */
function throwingClock() {
	const system = createSystemClock()
	let isArmed = false
	const clock: Clock = {
		now: () => system.now(),
		sleep: (milliseconds) => system.sleep(milliseconds),
		clearTimeout: (timer) => system.clearTimeout(timer),
		setTimeout: (params) => {
			if (!isArmed) return system.setTimeout(params)
			isArmed = false
			throw new Error('the clock takes no timer')
		},
	}
	return {
		clock,
		arm: () => {
			isArmed = true
		},
	}
}

/**
 * Runs a test-writer station whose run fails once its start is recorded (`fail` is the `onStarted` of that run), then
 * a second run on the same lot; answers what the first one left and what the second one did.
 */
async function failedRunOf(fail: (arm: () => void) => void) {
	const lot = runnerLotOf({ station: 'test-writer', step: 1 })
	const fake = fakeClaudeRowOf({ script: { turns: [{ steps: [], end: END_TURN }] } })
	const clock = throwingClock()
	const kit = runnerDepsOf({ lot, rows: { acp: [fake.row] }, clock: clock.clock })
	try {
		let socket = ''
		await runStation({
			lot: lot.name,
			cwd: lot.worktree,
			deps: kit.deps,
			onStarted: () => {
				socket = runAddressOf({ home: kit.home.path })?.path ?? ''
				fail(clock.arm)
			},
		}).catch(() => undefined)
		const ends = caseEventsOf(lot).filter((event) => event.kind === 'station.end')
		const left = {
			isSocketNamed: socket !== '',
			isSocketLeft: existsSync(socket),
			ends: ends.map((event) => pickOf({ event, keys: ['verdict', 'exit'] })),
		}
		const next = await runStation({
			lot: lot.name,
			cwd: lot.worktree,
			deps: kit.deps,
			onStarted: () => undefined,
		})
		return { left, next }
	} finally {
		kit.home.dispose()
		fake.dispose()
	}
}

/** One failed end with the relay's exit, and no socket left. */
const FAILED_AND_CLEARED = {
	isSocketNamed: true,
	isSocketLeft: false,
	ends: [{ verdict: 'failed', exit: 16 }],
}

describe('runStation: a throw after the start -> one failed end, the relay closed, the next run runs', () => {
	it.skipIf(process.platform === 'win32')(
		'a throwing onStarted -> exactly one end, the socket gone, the next run not station-running',
		async () => {
			const { left, next } = await failedRunOf(() => {
				throw new Error('the started report cannot be said')
			})

			expect(left).toEqual(FAILED_AND_CLEARED)
			expect(next).toMatchObject({ run: expect.any(String) })
		},
		20_000,
	)

	it.skipIf(process.platform === 'win32')(
		'a clock that throws as the prompt is watched -> exactly one failed end, the socket gone, the next run runs',
		async () => {
			const { left, next } = await failedRunOf((arm) => arm())

			expect(left).toEqual(FAILED_AND_CLEARED)
			expect(next).toMatchObject({ run: expect.any(String) })
		},
		20_000,
	)
})

describe('runStation: a throw after an outside prompt -> the failed end states what the relay heard', () => {
	it.skipIf(process.platform === 'win32')(
		'W-3: a prompt queued during the station turn, the run throwing before its end -> one failed end, exit 16, 1 prompt, atLeast',
		async () => {
			const gate = turnGateOf()
			let isArmed = false
			await withStationCase({
				station: 'test-writer',
				step: 1,
				bounds: PATIENT_BOUNDS,
				script: {
					turns: [
						{ steps: [gate.step], end: END_TURN },
						{ steps: [], end: END_TURN },
					],
				},
				deps: () => ({
					interrupted: () => {
						if (!isArmed) return false
						isArmed = false
						throw new Error('the interrupt cannot be read')
					},
				}),
				check: gate.releasedAfter(async (run) => {
					const reader = await liveReaderOf(run)
					reader.send({ type: 'prompt', id: 'p1', text: 'also run the lint' })
					const ack = await ackOf({ reader, id: 'p1' })
					expect(ack).toEqual({ type: 'ack', id: 'p1', result: 'queued' })
					isArmed = true
					gate.release()
					await run.running.catch(() => undefined)

					const ends = run.recorded().filter((event) => event.kind === 'station.end')
					expect(
						ends.map((event) => pickOf({ event, keys: ['verdict', 'exit', 'runner'] })),
					).toEqual([
						{
							verdict: 'failed',
							exit: 16,
							runner: expect.objectContaining({
								outside: { prompts: 1, answers: 0, cancels: 0 },
								tokenExactness: 'atLeast',
							}),
						},
					])
				}),
			})
		},
		30_000,
	)
})

describe('runStation: an end the lot refuses on the way out -> its lines and the run id reach the person', () => {
	it.skipIf(process.platform === 'win32')(
		'a throwing onStarted and a refused end -> the refusal line and the run id said or thrown',
		async () => {
			const lot = runnerLotOf({ station: 'test-writer', step: 1 })
			const fake = fakeClaudeRowOf({ script: { turns: [{ steps: [], end: END_TURN }] } })
			const said: string[] = []
			const kit = runnerDepsOf({
				lot,
				rows: { acp: [fake.row] },
				out: (line) => said.push(line),
			})
			try {
				let run = ''
				const thrown = await runStation({
					lot: lot.name,
					cwd: lot.worktree,
					deps: { ...kit.deps, station: refusingEndOf(kit.deps) },
					onStarted: (started) => {
						run = started.run
						throw new Error('the started report cannot be said')
					},
				}).then(
					() => '',
					(error: unknown) => String(error),
				)

				const read = [...said, thrown]
				expect({
					...readOf({ said: read, run }),
					isFirstErrorRead: read.join('\n').includes('the started report cannot be said'),
				}).toEqual({ ...BOTH_READ, isFirstErrorRead: true })
			} finally {
				kit.home.dispose()
				fake.dispose()
			}
		},
		30_000,
	)

	it.skipIf(process.platform === 'win32')(
		'the interrupt hook and a refused end -> the refusal line and the run id said before the hook returns',
		async () => {
			let hook: (() => void) | undefined
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [ASKING_TURN] },
				bounds: PATIENT_BOUNDS,
				deps: ({ base }) => ({
					station: refusingEndOf(base),
					onInterrupt: (registered) => {
						hook = registered
						return () => undefined
					},
				}),
				check: async (run) => {
					const reader = await liveReaderOf(run)
					const requestId = await heldRequestOf(reader)
					try {
						const before = run.lines.length

						hook?.()
						// synchronous: the process ends by the signal once the hook returns
						const said = run.lines.slice(before)

						expect(readOf({ said, run: run.started[0]?.run ?? '' })).toEqual(BOTH_READ)
					} finally {
						allowOf({ reader, requestId })
					}
				},
			})
		},
		30_000,
	)
})

describe('runStation: interrupted while the session opens -> interrupted-before-start', () => {
	it.skipIf(process.platform === 'win32')(
		'interrupted() true and an agent that exits at session/new -> the refusal, nothing recorded',
		async () => {
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: {
					session: {
						sessionId: 'session-claude',
						models: [{ value: 'haiku' }, { value: 'sonnet' }, { value: 'opus' }],
						model: 'opus',
						modes: ['default', 'acceptEdits', 'plan'],
						mode: 'default',
						exitOnNew: true,
					},
				},
				deps: () => ({ interrupted: () => true }),
				check: async (run) => {
					const report = await run.running

					expect(report).toEqual({
						refusal: 'interrupted-before-start',
						line: 'the run was interrupted before its start was recorded: nothing recorded',
					})
					expect(run.recorded()).toEqual([])
				},
			})
		},
		20_000,
	)
})

describe('runStation: interrupted while the agent starts -> interrupted-before-start', () => {
	it.skipIf(process.platform === 'win32')(
		'interrupted() true and an agent that exits at initialize -> the refusal, nothing recorded',
		async () => {
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: {
					initialize: {
						protocolVersion: FAKE_PROTOCOL_VERSION,
						agentInfo: { name: 'claude-agent-acp', version: FAKE_ADAPTER_VERSION },
						agentCapabilities: {},
						exitInstead: { steps: [], code: 1 },
					},
				},
				deps: () => ({ interrupted: () => true }),
				check: async (run) => {
					const report = await run.running

					expect(report).toEqual({
						refusal: 'interrupted-before-start',
						line: 'the run was interrupted before its start was recorded: nothing recorded',
					})
					expect(run.recorded()).toEqual([])
				},
			})
		},
		20_000,
	)
})
