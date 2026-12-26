import { filledOf } from '../station/template-fill.ts'
import { isRelayFrameRefused, relayFrameInOf } from './relay-frame-in.ts'
import { RELAY_FRAME_REFUSALS } from './relay.constants.ts'

import type { RunnerSession } from '../runner.types.ts'
import type { OutsideInput, RelayFrameIn, RelayReply, RelayTalk } from './relay.types.ts'

/**
 * What a reader's frames do (design SO5-A section 4, Talk): a prompt is queued on the session, a cancel and an answer
 * are passed on, a stop is handed to the run. Each accepted input is counted and given to `onOutside`. A prompt after
 * a stop is refused; once the run is ending, a prompt, a cancel and a stop are refused and an answer is not pending.
 */
export function relayTalkOf(params: {
	session: RunnerSession
	onStop(): void
	onOutside?(input: OutsideInput): void
}): RelayTalk {
	const { session, onStop, onOutside } = params
	const counts = { prompts: 0, answers: 0, cancels: 0 }
	const pending = new Set<Promise<unknown>>()
	let isStopped = false
	let isEnding = false

	function accepted(frame: RelayFrameIn): void {
		onOutside?.(frame)
	}

	function refuseAsEnding(each: {
		id: string
		what: 'prompt' | 'cancel' | 'stop'
		reply: RelayReply
	}): void {
		const line = filledOf({
			template: RELAY_FRAME_REFUSALS['run-ending'],
			values: { what: each.what },
		})
		each.reply({ type: 'ack', id: each.id, result: 'refused', line })
	}

	function onPrompt(each: {
		frame: Extract<RelayFrameIn, { type: 'prompt' }>
		reply: RelayReply
	}): void {
		const { frame, reply } = each
		if (isStopped || isEnding) return refuseAsEnding({ id: frame.id, what: 'prompt', reply })
		counts.prompts += 1
		accepted(frame)
		const turn = session.prompt({ text: frame.text, from: 'outside' })
		const tracked: Promise<unknown> = turn.finally(() => pending.delete(tracked))
		pending.add(tracked)
		reply({ type: 'ack', id: frame.id, result: 'queued' })
	}

	function onCancel(each: {
		frame: Extract<RelayFrameIn, { type: 'cancel' }>
		reply: RelayReply
	}): void {
		const { frame, reply } = each
		if (isEnding) return refuseAsEnding({ id: frame.id, what: 'cancel', reply })
		counts.cancels += 1
		accepted(frame)
		void session.cancel().then(() => reply({ type: 'ack', id: frame.id, result: 'cancel-sent' }))
	}

	function onAnswer(each: {
		frame: Extract<RelayFrameIn, { type: 'answer' }>
		reply: RelayReply
	}): void {
		const { frame, reply } = each
		// a turn can end with a request still held, which the session's close does not always cancel
		if (isEnding) return reply({ type: 'ack', id: frame.id, result: 'not-pending' })
		const answered = session.answerPermission({
			requestId: frame.requestId,
			decision: frame.decision,
		})
		if (answered.kind === 'not-pending') {
			reply({ type: 'ack', id: frame.id, result: 'not-pending' })
			return
		}
		counts.answers += 1
		accepted(frame)
		reply({ type: 'ack', id: frame.id, result: 'answered' })
	}

	function onStopFrame(each: {
		frame: Extract<RelayFrameIn, { type: 'stop' }>
		reply: RelayReply
	}): void {
		const { frame, reply } = each
		if (isEnding) return refuseAsEnding({ id: frame.id, what: 'stop', reply })
		isStopped = true
		accepted(frame)
		reply({ type: 'ack', id: frame.id, result: 'stopping' })
		onStop()
	}

	function onFrame(each: { frame: RelayFrameIn; reply: RelayReply }): void {
		const { frame, reply } = each
		if (frame.type === 'prompt') onPrompt({ frame, reply })
		else if (frame.type === 'cancel') onCancel({ frame, reply })
		else if (frame.type === 'answer') onAnswer({ frame, reply })
		else onStopFrame({ frame, reply })
	}

	return {
		handle({ line, reply }) {
			const frame = relayFrameInOf({ line })
			if (isRelayFrameRefused(frame)) {
				reply({ type: 'ack', id: frame.id, result: 'refused', line: frame.refused })
				return
			}
			onFrame({ frame, reply })
		},
		outside: () => ({ ...counts }),
		seal() {
			isEnding = true
		},
		async settle() {
			while (pending.size > 0) await Promise.allSettled(pending)
			isEnding = true
		},
	}
}

/** The line that refuses a line past `limit` bytes. */
export function relayTooLongLineOf(params: { limit: number }): string {
	return filledOf({ template: RELAY_FRAME_REFUSALS['line-too-long'], values: params })
}
