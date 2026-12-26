/**
 * What the backlog cases of the relay share: a history over 1 MiB on a session double, a reader that reads nothing
 * until resumed, and the limits of design rev 11 the relay takes.
 */
import { connect } from 'node:net'

import { eventually } from '../../factory/runner/__tests__/chat-kit.ts'
import { directRelayOf, rawFramesOf, rawReaderOf, textEventOf } from './relay-direct.ts'

import type { RelayAddress, RelayLimits } from '../../factory/runner/relay/relay.types.ts'
import type { DirectRelay, RawReader } from './relay-direct.ts'

export type BacklogLimits = Partial<RelayLimits> & {
	drainWaitMilliseconds?: number
	closeWaitMilliseconds?: number
	backlogWaitMilliseconds?: number
}

/** A safety net far above every limit a case sets: no case reads how long something took. */
export const SAFETY_MILLISECONDS = 20_000

/** One event of 150 000 characters: ten of them are over the 1 MiB reader bound. */
export const BIG_TEXT = 'x'.repeat(150_000)

export type AnsweredRelay = DirectRelay & { answers: unknown[] }

/**
 * A relay on a session double that keeps the last ten events, `events` big ones already played, and its answers kept:
 * an answer frame reaching the session is how a case knows the relay has the reader that sent it.
 */
export async function backlogRelayOf(params: {
	limits?: BacklogLimits
	events?: number
}): Promise<AnsweredRelay> {
	const limits: BacklogLimits = { historyEvents: 10, ...params.limits }
	const direct = await directRelayOf({ limits })
	const answers: unknown[] = []
	Object.assign(direct.double.session, {
		answerPermission: (answer: unknown) => {
			answers.push(answer)
			return { kind: 'answered' }
		},
	})
	playBig({ direct, count: params.events ?? 12 })
	return { ...direct, answers }
}

export function playBig(params: { direct: DirectRelay; count: number }): void {
	for (let index = 0; index < params.count; index++) {
		params.direct.double.emit(textEventOf(BIG_TEXT))
	}
}

/** A reader that reads nothing yet, once the relay has it: its answer frame reached the session. */
export async function pausedReaderOf(relay: AnsweredRelay): Promise<RawReader> {
	const reader = rawReaderOf({ address: relay.address })
	reader.pause()
	const answersBefore = relay.answers.length
	reader.write(
		`${JSON.stringify({ type: 'answer', id: 'a-1', requestId: 'p-1', decision: 'allow' })}\n`,
	)
	await eventually({
		check: () => relay.answers.length > answersBefore,
		milliseconds: SAFETY_MILLISECONDS,
	})
	return reader
}

/** Waits for the relay to close the reader. */
export function closedOf(reader: RawReader): Promise<boolean> {
	return eventually({ check: () => reader.closed(), milliseconds: SAFETY_MILLISECONDS })
}

/** The history and end of a reader: each event's `seq`, then `ended` when it got it; acks and the hello left out. */
export function seenOf(reader: RawReader): (number | string)[] {
	return rawFramesOf(reader).flatMap<number | string>(function seqOf(frame) {
		if (frame.type === 'event') return [frame.seq]
		return frame.type === 'ended' ? ['ended'] : []
	})
}

/** The `seq` numbers `from` to `to`. */
export function seqsOf(params: { from: number; to: number }): number[] {
	return Array.from({ length: params.to - params.from + 1 }, (_, index) => params.from + index)
}

/** A client that never closes its side and reads nothing: what a write of it fails with, once it does. */
export type HalfOpenClient = {
	write(text: string): void
	errorCode(): string | undefined
	destroy(): void
}

export function halfOpenClientOf(address: RelayAddress): HalfOpenClient {
	let code: string | undefined
	const socket = connect({ path: address.path, allowHalfOpen: true })
	socket.pause()
	socket.on('error', (error: NodeJS.ErrnoException) => {
		code = error.code
	})
	return {
		write: (text) => {
			if (!socket.destroyed) socket.write(text)
		},
		errorCode: () => code,
		destroy: () => socket.destroy(),
	}
}
