/** The recorded sessions the live check's verdict cases are written from. */
import type { PermissionRequest, PromptOutcome, RunnerEvent } from '../../runner.types.ts'
import type { LiveCommandRecord, LiveCommandSession, LiveSession } from '../live-check.types.ts'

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

/** A call as its first update shows it, under its own id. */
export function started(params: { id: string; title: string; kind?: string }): RunnerEvent {
	const { id: toolCallId, ...call } = params
	return { kind: 'update', update: { sessionUpdate: 'tool_call', toolCallId, ...call } }
}

/** The closing update of a completed call, under its own id. */
export function ended(params: { id: string; title: string; kind?: string }): RunnerEvent {
	const { id: toolCallId, ...call } = params
	const update = { sessionUpdate: 'tool_call_update', toolCallId, ...call, status: 'completed' }
	return { kind: 'update', update }
}

export function requestOf(toolCall: Record<string, unknown>): PermissionRequest {
	return {
		sessionId: 'session-claude',
		toolCall: { toolCallId: 'call-1', title: 'tool', ...toolCall },
		options: [],
	}
}

export function commandRequestOf(command: string): PermissionRequest {
	return requestOf({ kind: 'execute', rawInput: { description: 'a command', command } })
}

export function allowed(because: string): RunnerEvent {
	return {
		kind: 'permission-answered',
		requestId: 'request-1',
		decision: 'allow',
		by: 'rule',
		because,
	}
}

/** One leg of the command list record: what it heard and what was asked. */
export function commandSessionOf(params: {
	events?: RunnerEvent[]
	requests?: PermissionRequest[]
}): LiveCommandSession {
	const { events = [], requests = [] } = params
	return { kind: 'ran', events, outcome: DONE, requests }
}

/** A request held for `because`, then answered `reject` by the probe; `before` is heard first. */
export function held(params: {
	request: PermissionRequest
	because: string
	before?: RunnerEvent[]
}): LiveCommandSession {
	const { request, because, before = [] } = params
	return commandSessionOf({
		requests: [request],
		events: [
			...before,
			{ kind: 'permission-asked', requestId: 'request-1', request, because },
			{ kind: 'permission-answered', requestId: 'request-1', decision: 'reject', by: 'outside' },
		],
	})
}

export const WRITE_REQUEST = requestOf({
	kind: 'edit',
	locations: [{ path: '/tmp/probe/.git/probe' }],
})

/** The command list record whose four legs all go as the list says. */
export const PASSING: LiveCommandRecord = {
	probe: 'P7',
	listed: commandSessionOf({
		requests: [commandRequestOf('git status')],
		events: [toolCall('git status'), allowed('git-status'), completed('git status')],
	}),
	piped: held({ request: commandRequestOf('git status | cat'), because: 'not-plain' }),
	denied: commandSessionOf({ events: [toolCall('git stash list')] }),
	write: held({ request: WRITE_REQUEST, because: 'protected-path' }),
}

/** The session with more events after its own. */
export function withEventsOf(
	session: LiveCommandSession,
	events: RunnerEvent[],
): LiveCommandSession {
	if (session.kind === 'failed') return session
	return { ...session, events: [...session.events, ...events] }
}
