/**
 * The relay's talk side on a station run: the prompt, answer, cancel and stop frames a reader sends are passed to
 * the session, acknowledged, counted on the end, and the last prompt decides the outcome. The frames and the end
 * words are written out here, never read from the constants under test.
 */
import {
	END_TURN,
	permissionAnswersOf,
	promptTextsOf,
} from '../factory/runner/__tests__/chat-kit.ts'
import { requestsOf } from '../factory/runner/__tests__/lifecycle-kit.ts'
import { ackOf, eventFrameOf, frameWhere, runReaderOf } from './__tests__/relay-case.ts'
import { PATIENT_BOUNDS } from './__tests__/runner-verb-run.ts'
import { pickOf, startAndEndOf, withStationCase } from './__tests__/station-case.ts'
import { turnGateOf } from './__tests__/turn-gate.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeTurn } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { RelayReader } from '../factory/runner/__tests__/relay-kit.ts'
import type { StationCase } from './__tests__/station-case.ts'

const ATTESTED = {
	session: 'session-claude',
	agent: 'claude-agent-acp',
	processStarted: expect.any(String),
}

/** The attestation of an end nobody acted on, a turn reporting no usage. */
const SEEN = {
	...ATTESTED,
	outside: { prompts: 0, answers: 0, cancels: 0 },
	tokenExactness: 'atLeast',
}

/** The attestation of an end after one outside prompt. */
const PROMPTED = { ...SEEN, outside: { prompts: 1, answers: 0, cancels: 0 } }

const OPTIONS = [
	{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' },
	{ optionId: 'reject-once-id', name: 'No', kind: 'reject_once' },
]

/** A turn end that states its usage, so the run's observation is whole (no `; partial`). */
const END_WITH_USAGE: FakeTurn['end'] = {
	kind: 'result',
	stopReason: 'end_turn',
	usage: {
		inputTokens: 10,
		outputTokens: 20,
		cachedReadTokens: 30,
		cachedWriteTokens: 40,
		totalTokens: 100,
	},
}

/** A turn that waits for a cancel and ends cancelled. */
const SILENT_TURN: FakeTurn = {
	steps: [{ kind: 'wait-for-cancel' }],
	end: { kind: 'cancelled' },
}

const joined: RelayReader[] = []

afterEach(() => {
	for (const reader of joined.splice(0)) reader.close()
})

/** A reader that has its hello: the relay is listening and the run is on. */
async function joinedOf(run: StationCase): Promise<RelayReader> {
	const reader = await runReaderOf({ home: run.home.path })
	joined.push(reader)
	const hello = await frameWhere({
		reader,
		isWanted: (frame) => frame.type === 'hello',
	})
	expect(hello).toMatchObject({ type: 'hello' })
	return reader
}

/** The end event's fields a talk case pins. */
function endOf(run: StationCase): Record<string, unknown> {
	return pickOf({
		event: startAndEndOf(run.recorded()).end,
		keys: ['kind', 'verdict', 'exit', 'agent', 'runner'],
	})
}

describe('relay frames: a prompt frame -> queued, sent to the agent after the turn, counted on the end', () => {
	it('a prompt frame during the station turn -> ack queued, the fake gets the text as its second prompt, the end counts 1 prompt', async () => {
		const gate = turnGateOf()
		await withStationCase({
			station: 'test-writer',
			step: 1,
			bounds: PATIENT_BOUNDS,
			script: {
				turns: [
					{ steps: [gate.step], end: END_WITH_USAGE },
					{ steps: [{ kind: 'chunk', text: 'Done.' }], end: END_WITH_USAGE },
				],
			},
			check: gate.releasedAfter(async (run) => {
				const reader = await joinedOf(run)
				reader.send({ type: 'prompt', id: 'p1', text: 'also run the lint' })
				const ack = await ackOf({ reader, id: 'p1' })
				expect(ack).toEqual({ type: 'ack', id: 'p1', result: 'queued' })

				gate.release()
				await run.running

				expect(promptTextsOf(run.fake).slice(1)).toEqual(['also run the lint'])
				expect(endOf(run)).toMatchObject({
					exit: 0,
					runner: { ...PROMPTED, tokenExactness: 'exact' },
				})
				reader.close()
			}),
		})
	})
})

describe('relay frames: an interrupt after an outside prompt -> the end written by the hook counts it', () => {
	it('W-2: a prompt frame acknowledged queued during the station turn, then the interrupt hook -> one end before the hook returns, 1 prompt, atLeast', async () => {
		let hook: (() => void) | undefined
		const gate = turnGateOf()
		await withStationCase({
			station: 'test-writer',
			step: 1,
			bounds: PATIENT_BOUNDS,
			script: {
				turns: [
					{ steps: [gate.step], end: END_WITH_USAGE },
					{ steps: [{ kind: 'chunk', text: 'Done.' }], end: END_WITH_USAGE },
				],
			},
			deps: () => ({
				onInterrupt: (registered) => {
					hook = registered
					return () => undefined
				},
			}),
			check: gate.releasedAfter(async (run) => {
				const reader = await joinedOf(run)
				reader.send({ type: 'prompt', id: 'p1', text: 'also run the lint' })
				const ack = await ackOf({ reader, id: 'p1' })
				expect(ack).toEqual({ type: 'ack', id: 'p1', result: 'queued' })

				hook?.()
				// synchronous: nothing awaited between the hook and the read
				const endsAtOnce = run.recorded().filter((event) => event.kind === 'station.end')
				gate.release()
				await run.running

				expect(
					endsAtOnce.map((event) => pickOf({ event, keys: ['verdict', 'exit', 'runner'] })),
				).toEqual([{ verdict: 'failed', exit: 12, runner: PROMPTED }])
				expect(run.recorded().filter((event) => event.kind === 'station.end')).toHaveLength(1)
				reader.close()
			}),
		})
	})
})

describe('relay frames: an answer frame -> the held request answered once, the repeat not pending', () => {
	it('two answer frames for one held execute request -> allow_once sent once, acks answered then not-pending', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: {
				turns: [
					{
						steps: [
							{
								kind: 'permission',
								options: OPTIONS,
								toolCall: {
									kind: 'execute',
									title: 'Print the folder',
									rawInput: { command: 'echo done' },
								},
							},
							{ kind: 'chunk', text: 'Done.' },
						],
						end: END_WITH_USAGE,
					},
				],
			},
			check: async (run) => {
				const reader = await joinedOf(run)
				const asked = await eventFrameOf({ reader, kind: 'permission-asked' })
				expect(asked).toMatchObject({ type: 'event' })
				const requestId =
					asked?.type === 'event' && asked.event.kind === 'permission-asked'
						? asked.event.requestId
						: ''

				reader.send({ type: 'answer', id: 'a1', requestId, decision: 'allow' })
				const first = await ackOf({ reader, id: 'a1' })
				expect(first).toEqual({ type: 'ack', id: 'a1', result: 'answered' })
				reader.send({ type: 'answer', id: 'a2', requestId, decision: 'allow' })
				const second = await ackOf({ reader, id: 'a2' })
				expect(second).toEqual({
					type: 'ack',
					id: 'a2',
					result: 'not-pending',
				})

				await run.running

				expect(permissionAnswersOf(run.fake)).toEqual([
					{ outcome: 'selected', optionId: 'allow-once-id' },
				])
				expect(endOf(run)).toMatchObject({
					exit: 0,
					runner: {
						...SEEN,
						outside: { prompts: 0, answers: 1, cancels: 0 },
						tokenExactness: 'exact',
					},
				})
				reader.close()
			},
		})
	})
})

describe('relay frames: a cancel or stop frame during the turn -> sent to the session, acknowledged, the end of its outcome', () => {
	it('a cancel frame during a silent turn -> session/cancel sent, ack cancel-sent, end verdict failed, exit 10', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [SILENT_TURN] },
			check: async (run) => {
				const reader = await joinedOf(run)
				const started = await eventFrameOf({ reader, kind: 'prompt-started' })
				expect(started).toMatchObject({ type: 'event' })

				reader.send({ type: 'cancel', id: 'c1' })
				const ack = await ackOf({ reader, id: 'c1' })
				expect(ack).toEqual({ type: 'ack', id: 'c1', result: 'cancel-sent' })
				await run.running

				expect(requestsOf({ fake: run.fake, method: 'session/cancel' })).toHaveLength(1)
				expect(endOf(run)).toMatchObject({
					kind: 'station.end',
					verdict: 'failed',
					exit: 10,
				})
				reader.close()
			},
		})
	})

	it('a stop frame during a silent turn -> ack stopping, the session closed, exactly one station.end (exit 12, verdict failed)', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [SILENT_TURN] },
			check: async (run) => {
				const reader = await joinedOf(run)
				const started = await eventFrameOf({ reader, kind: 'prompt-started' })
				expect(started).toMatchObject({ type: 'event' })

				reader.send({ type: 'stop', id: 's1' })
				const ack = await ackOf({ reader, id: 's1' })
				expect(ack).toEqual({ type: 'ack', id: 's1', result: 'stopping' })
				const report = await run.running

				expect(report).toMatchObject({
					result: { outcome: { kind: 'stopped', by: 'outside' } },
				})
				expect(requestsOf({ fake: run.fake, method: 'session/close' })).toHaveLength(1)
				expect(run.recorded().filter((event) => event.kind === 'station.end')).toHaveLength(1)
				expect(endOf(run)).toMatchObject({
					verdict: 'failed',
					exit: 12,
					runner: SEEN,
				})
				expect(endOf(run).runner).toEqual(SEEN)
				reader.close()
			},
		})
	})
})

describe('relay frames: the last prompt decides the outcome, whatever sent it', () => {
	it('the station turn ends end_turn, then an outside prompt ends over budget -> end verdict limit, exit 4, no verdict origin', async () => {
		const gate = turnGateOf()
		await withStationCase({
			station: 'test-writer',
			step: 1,
			bounds: PATIENT_BOUNDS,
			script: {
				turns: [
					{ steps: [gate.step], end: END_TURN },
					{
						steps: [{ kind: 'usage', used: 200_000, size: 300_000 }, { kind: 'wait-for-cancel' }],
						end: { kind: 'cancelled' },
					},
				],
			},
			check: gate.releasedAfter(async (run) => {
				const reader = await joinedOf(run)

				reader.send({ type: 'prompt', id: 'p1', text: 'now read everything' })
				const ack = await ackOf({ reader, id: 'p1' })
				expect(ack).toEqual({ type: 'ack', id: 'p1', result: 'queued' })
				gate.release()
				await run.running

				expect(endOf(run)).toMatchObject({
					verdict: 'limit',
					exit: 4,
					runner: PROMPTED,
				})
				expect(endOf(run).runner).toEqual(PROMPTED)
				reader.close()
			}),
		})
	})

	it('a reviewer turn ends end_turn, then an outside prompt ends with verdict: approve -> end verdict failed, exit 17, no verdict origin, the run closed', async () => {
		const gate = turnGateOf()
		await withStationCase({
			station: 'reviewer',
			round: 1,
			bounds: PATIENT_BOUNDS,
			script: {
				turns: [
					{
						steps: [{ kind: 'chunk', text: 'Looking at it.' }, gate.step],
						end: END_TURN,
					},
					{
						steps: [{ kind: 'chunk', text: 'Fine.\nverdict: approve' }],
						end: END_TURN,
					},
				],
			},
			check: gate.releasedAfter(async (run) => {
				const reader = await joinedOf(run)

				reader.send({ type: 'prompt', id: 'p1', text: 'give your verdict' })
				const ack = await ackOf({ reader, id: 'p1' })
				expect(ack).toEqual({ type: 'ack', id: 'p1', result: 'queued' })
				gate.release()
				await run.running

				const { start, end } = startAndEndOf(run.recorded())
				expect(endOf(run)).toMatchObject({
					verdict: 'failed',
					exit: 17,
					runner: PROMPTED,
				})
				expect(endOf(run).runner).toEqual(PROMPTED)
				expect(end?.run).toBe(start?.id)
				reader.close()
			}),
		})
	})
})
