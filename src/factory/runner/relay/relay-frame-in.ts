import { isRecord } from '../../is-record.ts'
import { RELAY_FRAME_REFUSALS, RELAY_UNKNOWN_FRAME_ID } from './relay.constants.ts'

import type { RelayFrameIn, RelayFrameRefused } from './relay.types.ts'

/** Reads the frame a reader sent as one line, or says why it is none. */
export function relayFrameInOf(params: { line: string }): RelayFrameIn | RelayFrameRefused {
	let parsed: unknown
	try {
		parsed = JSON.parse(params.line)
	} catch {
		return { refused: RELAY_FRAME_REFUSALS['not-json'], id: RELAY_UNKNOWN_FRAME_ID }
	}
	if (!isRecord(parsed)) {
		return { refused: RELAY_FRAME_REFUSALS['not-a-frame'], id: RELAY_UNKNOWN_FRAME_ID }
	}
	const id = typeof parsed.id === 'string' ? parsed.id : RELAY_UNKNOWN_FRAME_ID
	const notAFrame = { refused: RELAY_FRAME_REFUSALS['not-a-frame'], id }
	if (typeof parsed.id !== 'string') return notAFrame
	if (parsed.type === 'prompt' && typeof parsed.text === 'string') {
		return { type: 'prompt', id, text: parsed.text }
	}
	if (
		parsed.type === 'answer' &&
		typeof parsed.requestId === 'string' &&
		(parsed.decision === 'allow' || parsed.decision === 'reject')
	) {
		return { type: 'answer', id, requestId: parsed.requestId, decision: parsed.decision }
	}
	if (parsed.type === 'cancel' || parsed.type === 'stop') return { type: parsed.type, id }
	return notAFrame
}

/** Whether the read is a refusal. */
export function isRelayFrameRefused(
	value: RelayFrameIn | RelayFrameRefused,
): value is RelayFrameRefused {
	return 'refused' in value
}
