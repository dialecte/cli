import { isRecord } from '../../is-record.ts'
import { TOOL_UPDATE_KINDS, TRANSCRIPT_TEXT_LIMIT } from './transcript.constants.ts'

import type { RunnerEvent, RunnerSession } from '../runner.types.ts'
import type { EndedPrompt, Transcript } from './transcript.types.ts'

/** The text of an `agent_message_chunk` update, or undefined for any other update. */
function chunkOf(params: { event: RunnerEvent }): string | undefined {
	const { event } = params
	if (event.kind !== 'update' || event.update.sessionUpdate !== 'agent_message_chunk') {
		return undefined
	}
	const { content } = event.update
	return isRecord(content) && typeof content.text === 'string' ? content.text : undefined
}

/**
 * Reads a session's prompts from its events: each prompt's outcome and the agent's last message of it (the chunks
 * since its last tool call).
 */
export function transcriptOf(params: { session: RunnerSession }): Transcript {
	const ended: EndedPrompt[] = []
	let current: { from: 'runner' | 'outside'; text: string } | undefined
	let afterTool = false
	const unsubscribe = params.session.subscribe({
		listener(event) {
			if (event.kind === 'prompt-started') {
				current = { from: event.from, text: '' }
				afterTool = false
				return
			}
			if (event.kind === 'prompt-ended' && current !== undefined) {
				ended.push({ outcome: event.outcome, text: current.text, from: current.from })
				current = undefined
				return
			}
			if (event.kind === 'update' && TOOL_UPDATE_KINDS.includes(event.update.sessionUpdate)) {
				afterTool = true
				return
			}
			const chunk = chunkOf({ event })
			if (chunk === undefined || current === undefined) return
			const text = afterTool ? chunk : `${current.text}${chunk}`
			current = { from: current.from, text: text.slice(-TRANSCRIPT_TEXT_LIMIT) }
			afterTool = false
		},
	})
	return {
		prompts: () => ended,
		stop: unsubscribe,
	}
}
