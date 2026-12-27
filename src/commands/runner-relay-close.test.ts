/**
 * The relay's close (design SO5-A section 4): the lot's end is written first, then every reader's queue is flushed,
 * within a bound, not on an interrupt; a late stop or cancel leaves the recorded end alone. No case reads a duration:
 * each asserts an order and an outcome, its waits safety nets.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { END_TURN, eventually, valueWithin } from '../factory/runner/__tests__/chat-kit.ts'
import { shortStateHome } from '../factory/runner/__tests__/relay-kit.ts'
import {
	backlogRelayOf,
	closedOf,
	pausedReaderOf,
	SAFETY_MILLISECONDS,
	seenOf,
	seqsOf,
} from './__tests__/relay-backlog.ts'
import { ackOf, frameWhere, runAddressOf } from './__tests__/relay-case.ts'
import { closeOf, rawFramesOf } from './__tests__/relay-direct.ts'
import { endVerbCases, heldRequestOf, liveReaderOf } from './__tests__/runner-verb-run.ts'
import { pickOf, startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { StationRunOutcome } from '../factory/runner/station/station-run.types.ts'

afterEach(endVerbCases)

const OPTIONS = [
	{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' },
	{ optionId: 'reject-once-id', name: 'No', kind: 'reject_once' },
]

const TOOL_CALL = { kind: 'execute', title: 'Print the folder', rawInput: { command: 'echo done' } }

/** Whether a promise is still pending once everything already queued has run. */
async function isPending(promise: Promise<unknown>): Promise<boolean> {
	let isSettled = false
	void promise.then(() => {
		isSettled = true
	})
	await new Promise((resolve) => setImmediate(resolve))
	return !isSettled
}

describe('relay close with a reader mid-history -> it waits for the reader, then every frame and ended', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		outcome: StationRunOutcome
		exit: number
	}>([
		{
			name: 'L-13 a paused reader, close at exit 0 -> pending, then every frame and ended',
			outcome: { kind: 'ended', stopReason: 'end_turn' },
			exit: 0,
		},
		{
			name: 'L-13 a paused reader, close at exit 8 -> pending, then every frame and ended',
			outcome: { kind: 'agent-error', code: -32603, message: 'boom' },
			exit: 8,
		},
	])('$name', async ({ outcome, exit }) => {
		const relay = await backlogRelayOf({
			limits: { drainWaitMilliseconds: 60_000, backlogWaitMilliseconds: 60_000 },
		})
		try {
			const reader = await pausedReaderOf(relay)
			const { started } = relay
			if (!('close' in started)) throw new Error('the relay did not start')

			const closing = started.close({ outcome, exit })
			const isWaiting = await isPending(closing)
			reader.resume()
			await closedOf(reader)
			const closed = await valueWithin({
				promise: closing.then(() => 'closed'),
				milliseconds: 10_000,
			})
			const last = rawFramesOf(reader).at(-1)

			expect({
				isWaiting,
				closed,
				seen: seenOf(reader),
				exit: last?.type === 'ended' ? last.exit : undefined,
			}).toEqual({
				isWaiting: true,
				closed: 'closed',
				seen: [...seqsOf({ from: 3, to: 12 }), 'ended'],
				exit,
			})
		} finally {
			relay.home.dispose()
		}
	})

	it.skipIf(process.platform === 'win32')(
		'L-13 a station run -> the lot end is written while the relay socket still exists',
		async () => {
			let socket = ''
			const atEnd: boolean[] = []
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: { turns: [{ steps: [], end: END_TURN }] },
				deps: ({ base }) => ({
					station: (params) => {
						const home = base.stateHome.environment?.XDG_STATE_HOME ?? ''
						if (params.words[1] === 'start') socket = runAddressOf({ home })?.path ?? ''
						if (params.words[1] === 'end') atEnd.push(socket !== '' && existsSync(socket))
						return base.station(params)
					},
				}),
				check: async (run) => {
					await run.running

					expect(atEnd).toEqual([true])
				},
			})
		},
		20_000,
	)

	it.skipIf(process.platform === 'win32')(
		'L-13 a station run ending 8 with a reader that reads -> it gets ended with exit 8',
		async () => {
			await withStationCase({
				station: 'test-writer',
				step: 1,
				script: {
					turns: [
						{
							steps: [{ kind: 'permission', options: OPTIONS, toolCall: TOOL_CALL }],
							end: { kind: 'error', code: -32603, message: 'boom' },
						},
					],
				},
				check: async (run) => {
					const reader = await liveReaderOf(run)
					const requestId = await heldRequestOf(reader)

					reader.send({ type: 'answer', id: 'a-1', requestId, decision: 'allow' })
					const ended = await frameWhere({ reader, isWanted: (frame) => frame.type === 'ended' })

					expect(ended).toMatchObject({ type: 'ended', exit: 8 })
				},
			})
		},
		20_000,
	)

	it.skipIf(process.platform === 'win32')(
		'L-13 a reader that never drains, backlog wait 500 -> close waits for it, destroys it and resolves',
		async () => {
			const relay = await backlogRelayOf({
				limits: { drainWaitMilliseconds: 60_000, backlogWaitMilliseconds: 500 },
			})
			try {
				const reader = await pausedReaderOf(relay)

				const closing = closeOf(relay)
				const isWaiting = await isPending(closing)
				const closed = await valueWithin({
					promise: closing.then(() => 'closed'),
					milliseconds: 10_000,
				})
				reader.resume()
				const isReaderClosed = await closedOf(reader)

				expect({
					isWaiting,
					closed,
					isReaderClosed,
					ended: seenOf(reader).includes('ended'),
				}).toEqual({ isWaiting: true, closed: 'closed', isReaderClosed: true, ended: false })
			} finally {
				relay.home.dispose()
			}
		},
	)

	it.skipIf(process.platform === 'win32')(
		'L-13 an interrupted run, a reader that never drains -> close does not wait for it',
		async () => {
			const relay = await backlogRelayOf({
				limits: { drainWaitMilliseconds: 60_000, backlogWaitMilliseconds: 60_000 },
			})
			const reader = await pausedReaderOf(relay)
			try {
				const outcome: StationRunOutcome = { kind: 'stopped', by: 'interrupt' }
				const started = relay.started
				if (!('close' in started)) throw new Error('the relay did not start')

				const closed = await valueWithin({
					promise: started.close({ outcome, exit: 12 }).then(() => 'closed'),
					milliseconds: 10_000,
				})

				expect(closed).toBe('closed')
			} finally {
				reader.destroy()
				relay.home.dispose()
			}
		},
	)
})

describe('a relay closing on a run that threw, not settled -> a stop and a prompt refused, nothing passed on', () => {
	it.skipIf(process.platform === 'win32')(
		'close waits for a slow reader, which sends stop and prompt -> both refused as ending, no stop, no prompt',
		async () => {
			const relay = await backlogRelayOf({
				limits: { drainWaitMilliseconds: 60_000, backlogWaitMilliseconds: 60_000 },
			})
			const reader = await pausedReaderOf(relay)
			try {
				const closing = closeOf(relay)
				const isWaiting = await isPending(closing)

				reader.write(`${JSON.stringify({ type: 'stop', id: 's-1' })}\n`)
				reader.write(`${JSON.stringify({ type: 'prompt', id: 'p-1', text: 'go on' })}\n`)
				reader.resume()
				await closedOf(reader)
				await closing

				expect({
					isWaiting,
					acks: rawFramesOf(reader).filter((frame) => frame.type === 'ack' && frame.id !== 'a-1'),
					stops: relay.stops,
					prompts: relay.double.prompts,
				}).toEqual({
					isWaiting: true,
					acks: [
						{
							type: 'ack',
							id: 's-1',
							result: 'refused',
							line: 'the run is ending: no stop is accepted',
						},
						{
							type: 'ack',
							id: 'p-1',
							result: 'refused',
							line: 'the run is ending: no prompt is accepted',
						},
					],
					stops: [],
					prompts: [],
				})
			} finally {
				reader.destroy()
				relay.home.dispose()
			}
		},
		30_000,
	)
})

describe('a stop or a cancel while the session closes -> the recorded end keeps its verdict and exit', () => {
	it.skipIf(process.platform === 'win32').each<{ name: string; type: 'stop' | 'cancel' }>([
		{ name: 'V-4e stop sent while the close is held -> the end keeps exit 0', type: 'stop' },
		{ name: 'V-4e cancel sent while the close is held -> the end keeps exit 0', type: 'cancel' },
	])(
		'$name',
		async ({ type }) => {
			const gate = shortStateHome()
			const released = join(gate.path, 'close-answer')
			try {
				await withStationCase({
					station: 'test-writer',
					step: 1,
					script: { closeGate: released, turns: [{ steps: [], end: END_TURN }] },
					check: async (run) => {
						try {
							const reader = await liveReaderOf(run)
							const isClosing = await eventually({
								check: () =>
									run.fake.received().some((message) => message.method === 'session/close'),
								milliseconds: SAFETY_MILLISECONDS,
							})

							reader.send({ type, id: 'x-1' })
							const ack = await ackOf({ reader, id: 'x-1' })
							writeFileSync(released, '')
							await run.running

							const { end } = startAndEndOf(run.recorded())
							expect({ isClosing, end: pickOf({ event: end, keys: ['verdict', 'exit'] }) }).toEqual(
								{
									isClosing: true,
									end: { exit: 0 },
								},
							)
							// the run gives up on a held close after 5 s: a stop or cancel that comes later gets no answer
							expect([
								undefined,
								{
									type: 'ack',
									id: 'x-1',
									result: 'refused',
									line: `the run is ending: no ${type} is accepted`,
								},
							]).toContainEqual(ack)
						} finally {
							writeFileSync(released, '')
						}
					},
				})
			} finally {
				gate.dispose()
			}
		},
		30_000,
	)
})
