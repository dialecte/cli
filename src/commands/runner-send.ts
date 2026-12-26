import { randomUUID } from 'node:crypto'

import {
	RELAY_ACK_WAIT_MILLISECONDS,
	RELAY_UNKNOWN_FRAME_ID,
} from '../factory/runner/relay/relay.constants.ts'
import { stationRefusalOf } from '../factory/runner/station/station-refusal.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { refusedOf } from './runner-render.ts'
import { lostOf, sessionClientOf } from './runner-session.ts'
import { RUNNER_LINES } from './runner.constants.ts'

import type { RunnerAck } from '../factory/json-schema/generated/runner.schema.generated.ts'
import type { RelayAck, RelayClient, RelayFrameIn } from '../factory/runner/relay/relay.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { RunnerAckWait, RunnerCall, RunnerFrameVerb } from './runner.types.ts'

/** The frame a verb sends, from the words after the session. */
function frameOf(params: {
	verb: RunnerFrameVerb
	id: string
	words: readonly string[]
}): RelayFrameIn {
	const { verb, id, words } = params
	const [first = '', second = ''] = words
	if (verb === 'send') return { type: 'prompt', id, text: first }
	if (verb === 'answer') {
		return {
			type: 'answer',
			id,
			requestId: first,
			decision: second === 'allow' ? 'allow' : 'reject',
		}
	}
	return { type: verb, id }
}

/** Sends the frame and waits for its acknowledgement, a close of the relay or the end of the wait. */
function ackedOf(params: { client: RelayClient; frame: RelayFrameIn }): Promise<RunnerAckWait> {
	const { client, frame } = params
	return new Promise((resolve) => {
		const timer = setTimeout(() => done('silent'), RELAY_ACK_WAIT_MILLISECONDS)
		function done(waited: RunnerAckWait): void {
			clearTimeout(timer)
			resolve(waited)
		}
		client.subscribe({
			listener(received) {
				if (received.type !== 'ack') return
				// a line the relay could not read is refused under no id: one frame was sent, so it is this one
				const isRefusedUnread =
					received.id === RELAY_UNKNOWN_FRAME_ID && received.result === 'refused'
				if (received.id === frame.id || isRefusedUnread) done(received)
			},
		})
		void client.closed.then(() => done('closed'))
		client.send(frame)
	})
}

/** The result of an acknowledgement: its line and exit, or its `--json` object. */
function ackResultOf(params: {
	ack: RelayAck
	sessionId: string
	words: readonly string[]
	json: boolean
}): CommandResult {
	const { ack, sessionId, words, json } = params
	const exitCode = ack.result === 'refused' ? 2 : ack.result === 'not-pending' ? 1 : 0
	if (json) {
		const { id, result, line } = ack
		const object: RunnerAck = {
			schema: 1,
			kind: 'ack',
			session: sessionId,
			id,
			result,
			...(line !== undefined && { line }),
		}
		return { exitCode, output: jsonOf(object, 2) }
	}
	const [request = '', decision = ''] = words
	const values = { session: sessionId, id: ack.id, request, decision, line: ack.line ?? '' }
	const template = {
		queued: RUNNER_LINES.queued,
		'cancel-sent': RUNNER_LINES.cancelSent,
		answered: RUNNER_LINES.answerSent,
		'not-pending': RUNNER_LINES.notPending,
		stopping: RUNNER_LINES.stopping,
		refused: RUNNER_LINES.refused,
	}[ack.result]
	return { exitCode, output: textOf([fillMessage({ template, values })]) }
}

/** The refusal of a relay that acknowledged nothing in time. */
function noAckOf(params: { sessionId: string; json: boolean }): CommandResult {
	const { sessionId, json } = params
	return refusedOf({
		refusal: stationRefusalOf({
			refusal: 'relay-no-ack',
			values: { session: sessionId, ms: RELAY_ACK_WAIT_MILLISECONDS },
		}),
		json,
	})
}

/** `runner send|cancel|answer|stop <session> ...`: one frame to the live session and its one acknowledgement. */
export async function frameVerb(
	params: RunnerCall & { verb: RunnerFrameVerb },
): Promise<CommandResult> {
	const { verb, words, json, deps } = params
	const [sessionId = '', ...rest] = words
	const client = await sessionClientOf({ sessionId, deps })
	if ('refusal' in client) return refusedOf({ refusal: client, json })
	const ack = await ackedOf({ client, frame: frameOf({ verb, id: randomUUID(), words: rest }) })
	client.close()
	if (ack === 'closed') return lostOf({ sessionId, what: RUNNER_LINES.beforeAnswer, json })
	if (ack === 'silent') return noAckOf({ sessionId, json })
	return ackResultOf({ ack, sessionId, words: rest, json })
}
