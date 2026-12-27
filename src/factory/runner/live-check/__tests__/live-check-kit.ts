/** The recorded sessions the live check's verdict cases are written from. */
import type { PromptOutcome, RunnerEvent } from '../../runner.types.ts'
import type { LiveSession } from '../live-check.types.ts'

export const DONE: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }

export function ran(params: { events: RunnerEvent[]; outcome?: PromptOutcome }): LiveSession {
	const { events, outcome = DONE } = params
	return { kind: 'ran', events, outcome }
}

export function toolCall(title: string): RunnerEvent {
	return { kind: 'update', update: { sessionUpdate: 'tool_call', toolCallId: 'call-1', title } }
}

export function completed(title: string): RunnerEvent {
	const update = { sessionUpdate: 'tool_call_update', toolCallId: 'call-1', title }
	return { kind: 'update', update: { ...update, status: 'completed' } }
}

export function asked(params: { kind: string; path?: string }): RunnerEvent {
	const locations = params.path === undefined ? [] : [{ path: params.path }]
	return {
		kind: 'permission-asked',
		requestId: 'request-1',
		request: {
			sessionId: 'session-claude',
			toolCall: { toolCallId: 'call-1', kind: params.kind, title: 'tool', locations },
			options: [],
		},
	}
}
