/**
 * The relay's readers under backpressure (design SO5-A section 4): a history over 1 MiB reaches a healthy reader
 * whole, a frame is acted on when it arrives, a reader that makes no progress or lets the queue pass its bound is
 * dropped, and a half-open one is destroyed. No case reads a duration; every wait is a safety net.
 */
import { eventually } from '../factory/runner/__tests__/chat-kit.ts'
import {
	backlogRelayOf,
	closedOf,
	halfOpenClientOf,
	pausedReaderOf,
	playBig,
	SAFETY_MILLISECONDS,
	seenOf,
	seqsOf,
} from './__tests__/relay-backlog.ts'
import { closeOf, rawFramesOf, rawReaderOf, textEventOf } from './__tests__/relay-direct.ts'

import { describe, expect, it } from 'vitest'

import type { AnsweredRelay, BacklogLimits, HalfOpenClient } from './__tests__/relay-backlog.ts'

/** Closes the relay and drops its folder, whatever the case did. */
async function doneWith(relay: AnsweredRelay): Promise<void> {
	await closeOf(relay)
	relay.home.dispose()
}

/** A wait armed after another one: a relay timer armed before it, and shorter, has fired. */
function waited(milliseconds: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

describe('relay readers: a history over 1 MiB -> whole, in order, and frames served while it is written', () => {
	it.skipIf(process.platform === 'win32')(
		'L-7 a late healthy reader, live events emitted mid-history -> every seq once, in order, then ended',
		async () => {
			const relay = await backlogRelayOf({ limits: { drainWaitMilliseconds: 60_000 } })
			try {
				const reader = await pausedReaderOf(relay)
				playBig({ direct: relay, count: 2 })
				reader.resume()
				const closing = closeOf(relay)

				const isClosed = await closedOf(reader)
				await closing

				expect({ isClosed, seen: seenOf(reader) }).toEqual({
					isClosed: true,
					seen: [...seqsOf({ from: 3, to: 14 }), 'ended'],
				})
			} finally {
				await doneWith(relay)
			}
		},
	)

	it.skipIf(process.platform === 'win32')(
		'L-8 an answer frame sent at once -> answered, its ack before the last frame of the history',
		async () => {
			const relay = await backlogRelayOf({ limits: { drainWaitMilliseconds: 60_000 } })
			try {
				const reader = await pausedReaderOf(relay)
				const answered = [...relay.answers]
				reader.resume()
				await eventually({
					check: () => reader.closed() || seenOf(reader).includes(12),
					milliseconds: SAFETY_MILLISECONDS,
				})

				const types = rawFramesOf(reader).map((frame) =>
					frame.type === 'event' ? `event ${frame.seq}` : frame.type,
				)

				expect(answered).toEqual([{ requestId: 'p-1', decision: 'allow' }])
				expect(types).toContain('ack')
				expect(types.indexOf('ack')).toBeLessThan(types.indexOf('event 12'))
			} finally {
				await doneWith(relay)
			}
		},
	)
})

describe('relay readers: no progress or a queue past its bound -> that reader dropped, the others served', () => {
	it.skipIf(process.platform === 'win32')(
		'L-9 a reader paused mid-history past the drain wait -> closed with no ended; a second one gets everything',
		async () => {
			const relay = await backlogRelayOf({ limits: { drainWaitMilliseconds: 200 } })
			try {
				const stuck = await pausedReaderOf(relay)
				// two waits in a row: the relay's 200 ms timer, and its one re-arm when late, fire before the second ends
				await waited(1_000)
				await waited(1_000)
				stuck.resume()
				const isStuckClosed = await closedOf(stuck)
				for (let index = 0; index < 10; index++) relay.double.emit(textEventOf('small'))
				const second = rawReaderOf({ address: relay.address })
				await eventually({
					check: () => second.closed() || seenOf(second).includes(22),
					milliseconds: SAFETY_MILLISECONDS,
				})
				await closeOf(relay)
				await closedOf(second)

				expect({ isStuckClosed, stuckEnded: seenOf(stuck).includes('ended') }).toEqual({
					isStuckClosed: true,
					stuckEnded: false,
				})
				expect(seenOf(second)).toEqual([...seqsOf({ from: 13, to: 22 }), 'ended'])
			} finally {
				await doneWith(relay)
			}
		},
	)

	it.skipIf(process.platform === 'win32')(
		'L-10 a paused reader and over 1 MiB of live events behind its history -> closed with no ended',
		async () => {
			const relay = await backlogRelayOf({ limits: { drainWaitMilliseconds: 60_000 } })
			try {
				const reader = await pausedReaderOf(relay)
				playBig({ direct: relay, count: 10 })
				const closing = closeOf(relay)
				reader.resume()

				const isClosed = await closedOf(reader)
				await closing

				expect({ isClosed, ended: seenOf(reader).includes('ended') }).toEqual({
					isClosed: true,
					ended: false,
				})
			} finally {
				await doneWith(relay)
			}
		},
	)
})

describe('relay readers: a client that never closes its side -> destroyed after the close wait', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		end(params: { relay: AnsweredRelay; client: HalfOpenClient }): Promise<void>
	}>([
		{
			name: 'L-11 after the ended frame -> a later write fails: the reader is destroyed',
			end: ({ relay }) => closeOf(relay),
		},
		{
			name: 'L-11 after an over-long line -> a later write fails: the reader is destroyed',
			end: async ({ client }) => client.write(`${'a'.repeat(70_000)}\n`),
		},
	])('$name', async ({ end }) => {
		const limits: BacklogLimits = { closeWaitMilliseconds: 200 }
		const relay = await backlogRelayOf({ limits, events: 0 })
		const client = halfOpenClientOf(relay.address)
		try {
			relay.double.emit(textEventOf('one'))
			client.write(
				`${JSON.stringify({ type: 'answer', id: 'a-1', requestId: 'p-1', decision: 'allow' })}\n`,
			)
			await eventually({ check: () => relay.answers.length > 0, milliseconds: SAFETY_MILLISECONDS })
			await end({ relay, client })

			await eventually({
				check: () => {
					client.write('x')
					return client.errorCode() !== undefined
				},
				milliseconds: 10_000,
			})

			// macOS gives EPIPE, Linux may give ECONNRESET for a peer destroyed with unread bytes
			expect(['EPIPE', 'ECONNRESET']).toContain(client.errorCode())
		} finally {
			client.destroy()
			await doneWith(relay)
		}
	})
})

describe('relay readers: the close wait -> counted from the flush of the last frame, not from the close', () => {
	it.skipIf(process.platform === 'win32')(
		'L-11 a reader that resumes after the close wait has passed -> every frame then ended',
		async () => {
			const relay = await backlogRelayOf({
				limits: { closeWaitMilliseconds: 200, drainWaitMilliseconds: 60_000 },
			})
			try {
				const reader = await pausedReaderOf(relay)
				const closing = closeOf(relay)
				// a wait armed after a close-counted one of 200 ms: that one would have fired first
				await waited(1_000)
				reader.resume()

				const isClosed = await closedOf(reader)
				await closing

				expect({ isClosed, seen: seenOf(reader) }).toEqual({
					isClosed: true,
					seen: [...seqsOf({ from: 3, to: 12 }), 'ended'],
				})
			} finally {
				await doneWith(relay)
			}
		},
	)
})
