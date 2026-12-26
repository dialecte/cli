/**
 * A relay `stop` the agent does not follow, a line too long for the relay, and a `stop`, `cancel` or `answer` once the
 * run is ending (design SO5-A sections 4, 6.2 and 10). The clock of the first case is held by the case.
 */
import {
	agentAliveOf,
	END_TURN,
	eventually,
	valueWithin,
} from '../factory/runner/__tests__/chat-kit.ts'
import { killQuietly } from '../factory/runner/__tests__/fake-agent-row.ts'
import { RUN_BUDGET } from '../factory/runner/run-budget.constants.ts'
import { createSystemClock } from '../lib/progress/system-clock.ts'
import { backlogRelayOf } from './__tests__/relay-backlog.ts'
import { ackOf, eventFrameOf, runAddressOf } from './__tests__/relay-case.ts'
import { closeOf, rawFramesOf, rawReaderOf } from './__tests__/relay-direct.ts'
import { shownOf } from './__tests__/runner-verb-case.ts'
import { fakeRelayAt } from './__tests__/runner-verb-fake-relay.ts'
import {
	endVerbCases,
	liveReaderOf,
	SESSION,
	verbOfRun,
	withHeldRun,
} from './__tests__/runner-verb-run.ts'
import { withStationCase } from './__tests__/station-case.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { Clock } from '../factory/runner/runner.types.ts'
import type { Socket } from 'node:net'

afterEach(endVerbCases)

/** The system clock, except the first 5 000 ms timer set once armed: it waits for the case to fire it. */
function holdingClock() {
	const system = createSystemClock()
	let isArmed = false
	let held: (() => void) | undefined
	let heldTimer: unknown
	const clock: Clock = {
		now: () => system.now(),
		sleep: (milliseconds) => system.sleep(milliseconds),
		clearTimeout: (timer) => {
			// a timer the code cancels is no longer the case's to fire
			if (timer === heldTimer) held = undefined
			system.clearTimeout(timer)
		},
		setTimeout: (params) => {
			if (!isArmed || params.milliseconds !== 5_000) return system.setTimeout(params)
			isArmed = false
			held = params.callback
			heldTimer = system.setTimeout({ callback: () => undefined, milliseconds: 0 })
			return heldTimer
		},
	}
	return {
		clock,
		arm: () => {
			isArmed = true
		},
		isHolding: () => held !== undefined,
		fire: () => held?.(),
	}
}

/** A turn that says something every 100 ms for a minute and does not read a cancel. */
const DEAF_TURN: FakeTurn = {
	steps: Array.from({ length: 600 }, () => [
		{ kind: 'chunk' as const, text: 'still here ' },
		{ kind: 'pause' as const, milliseconds: 100 },
	]).flat(),
	end: END_TURN,
	ignoreCancel: true,
}

describe('relay stop: an agent that goes on through the cancel -> its process stopped after the close wait', () => {
	it.skipIf(process.platform === 'win32')(
		'R-11 stop on a turn that keeps sending events -> the agent stopped, outcome stopped by outside, not stalled',
		async () => {
			const held = holdingClock()
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [DEAF_TURN] },
				bounds: { stallMs: 60_000, budget: RUN_BUDGET },
				deps: () => ({ clock: held.clock }),
				check: async (run) => {
					try {
						const reader = await liveReaderOf(run)
						await eventFrameOf({ reader, kind: 'update' })
						held.arm()
						reader.send({ type: 'stop', id: 's-1' })
						await ackOf({ reader, id: 's-1' })
						const isHolding = await eventually({ check: held.isHolding, milliseconds: 10_000 })
						const seenBefore = reader.frames().length
						const isStillTalking = await eventually({
							check: () => reader.frames().length >= seenBefore + 3,
							milliseconds: 10_000,
						})
						const isAliveBefore = agentAliveOf(run.fake)

						expect({ isHolding, isStillTalking, isAliveBefore }).toEqual({
							isHolding: true,
							isStillTalking: true,
							isAliveBefore: true,
						})
						held.fire()
						const report = await valueWithin({ promise: run.running, milliseconds: 10_000 })

						expect(report).toMatchObject({
							result: { outcome: { kind: 'stopped', by: 'outside' } },
						})
						const isGone = await eventually({ check: () => !agentAliveOf(run.fake) })
						expect(isGone).toBe(true)
					} finally {
						const pid = run.fake.pid()
						if (pid !== undefined) killQuietly({ pid })
					}
				},
			})
		},
		40_000,
	)
})

describe('runner send: a line over the relay limit -> refused with the relay line', () => {
	it.skipIf(process.platform === 'win32')(
		'V-4d send with a text over 65536 bytes -> the line is longer than 65536 bytes, exit 2',
		async () => {
			await withHeldRun(async ({ run }) => {
				const answer = await verbOfRun({ run, argv: ['send', SESSION, 'x'.repeat(70_000)] })

				expect(shownOf(answer)).toEqual({
					exitCode: 2,
					stdout: [],
					stderr: ['runner: refused: the line is longer than 65536 bytes'],
				})
			})
		},
		20_000,
	)
})

/** A frame a reader sends once the run is ending, and what a fake relay or the real one answers. */
const LATE_FRAMES = [
	{ type: 'stop', id: 's-1' },
	{ type: 'cancel', id: 'c-1' },
	{ type: 'answer', id: 'a-1', requestId: 'permission-1', decision: 'allow' },
] as const

describe('relay once the run is ending: a stop, a cancel, an answer -> refused, nothing passed or counted', () => {
	it.skipIf(process.platform === 'win32').each<{ name: string; frame: number; ack: object }>([
		{
			name: 'V-4e stop after settle -> refused, no stop is accepted',
			frame: 0,
			ack: {
				type: 'ack',
				id: 's-1',
				result: 'refused',
				line: 'the run is ending: no stop is accepted',
			},
		},
		{
			name: 'V-4e cancel after settle -> refused, no cancel is accepted',
			frame: 1,
			ack: {
				type: 'ack',
				id: 'c-1',
				result: 'refused',
				line: 'the run is ending: no cancel is accepted',
			},
		},
		{
			name: 'L-14 answer after settle -> not-pending without asking the session',
			frame: 2,
			ack: { type: 'ack', id: 'a-1', result: 'not-pending' },
		},
	])('$name', async ({ frame, ack }) => {
		const relay = await backlogRelayOf({ events: 0 })
		const cancels: number[] = []
		Object.assign(relay.double.session, {
			cancel: async () => {
				cancels.push(1)
			},
		})
		const reader = rawReaderOf({ address: relay.address })
		try {
			const { started } = relay
			if (!('settle' in started)) throw new Error('the relay did not start')
			await started.settle()

			reader.write(`${JSON.stringify(LATE_FRAMES[frame])}\n`)
			await eventually({
				check: () => rawFramesOf(reader).some((each) => each.type === 'ack'),
				milliseconds: 10_000,
			})

			expect({
				acks: rawFramesOf(reader).filter((each) => each.type === 'ack'),
				stops: relay.stops,
				cancels,
				answers: relay.answers,
				outside: relay.outside,
				counted: started.outside(),
			}).toEqual({
				acks: [ack],
				stops: [],
				cancels: [],
				answers: [],
				outside: [],
				counted: { prompts: 0, answers: 0, cancels: 0 },
			})
		} finally {
			reader.destroy()
			await closeOf(relay)
			relay.home.dispose()
		}
	})
})

/** A relay that answers every frame it is sent with `ack`, under the frame's own id. */
function ackingRelayOf(ack: object) {
	return ({ socket, helloLine }: { socket: Socket; helloLine: string }) => {
		socket.write(helloLine)
		socket.once('data', (chunk) => {
			const { id } = JSON.parse(String(chunk)) as { id: string }
			socket.write(`${JSON.stringify({ type: 'ack', id, ...ack })}\n`)
		})
	}
}

describe('runner stop, cancel and answer on a relay whose run is ending -> the refusal line and exit', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		argv: string[]
		ack: object
		exitCode: number
		line: string
	}>([
		{
			name: 'V-4e stop refused by the relay -> its line, exit 2',
			argv: ['stop', SESSION],
			ack: { result: 'refused', line: 'the run is ending: no stop is accepted' },
			exitCode: 2,
			line: 'runner: refused: the run is ending: no stop is accepted',
		},
		{
			name: 'V-4e cancel refused by the relay -> its line, exit 2',
			argv: ['cancel', SESSION],
			ack: { result: 'refused', line: 'the run is ending: no cancel is accepted' },
			exitCode: 2,
			line: 'runner: refused: the run is ending: no cancel is accepted',
		},
		{
			name: 'L-14 answer not pending on the relay -> the not-pending line, exit 1',
			argv: ['answer', SESSION, 'permission-1', 'allow'],
			ack: { result: 'not-pending' },
			exitCode: 1,
			line: 'runner: permission permission-1 is not pending in session-claude',
		},
	])(
		'$name',
		async ({ argv, ack, exitCode, line }) => {
			await withHeldRun(async ({ run }) => {
				const path = runAddressOf({ home: run.home.path })?.path ?? ''
				const relay = await fakeRelayAt({ run, path, answer: ackingRelayOf(ack) })
				try {
					const answer = await verbOfRun({ run, argv })

					expect(shownOf(answer)).toEqual({ exitCode, stdout: [], stderr: [line] })
				} finally {
					relay.close()
				}
			})
		},
		20_000,
	)
})
