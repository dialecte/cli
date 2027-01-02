/**
 * `unaskedWatchOf` on the events of a session handed over one by one: a call that completed although its request
 * was refused, cancelled or not yet answered cancels the turn, and the last answer heard for the call counts. So
 * does a failed shell command never asked for, when its result text starts with its exit code.
 */
import { createFakeClock } from '../../../../test/fake-clock.ts'
import { unaskedWatchOf } from './unasked-watch.ts'

import { describe, expect, it } from 'vitest'

import type {
	AgentConnection,
	RunnerEvent,
	RunnerSession,
	VendorProfileId,
} from '../runner.types.ts'

/** The opening update of a call, which states its kind. */
function opened(params: { toolCallId: string; kind: string }): RunnerEvent {
	const { toolCallId, kind } = params
	const update = { sessionUpdate: 'tool_call', toolCallId, kind, status: 'pending' }
	return { kind: 'update', update }
}

/** The closing update of a call. */
function closed(params: { toolCallId: string; status: 'completed' | 'failed' }): RunnerEvent {
	const { toolCallId, status } = params
	return { kind: 'update', update: { sessionUpdate: 'tool_call_update', toolCallId, status } }
}

/** The update of a failed call, naming its tool and holding its result text. */
function failedWith(params: { toolName: 'Bash' | 'Edit'; rawOutput: string }): RunnerEvent {
	const { toolName, rawOutput } = params
	const update = {
		sessionUpdate: 'tool_call_update',
		toolCallId: 'call-a',
		status: 'failed',
		rawOutput,
		_meta: { claudeCode: { toolName } },
	}
	return { kind: 'update', update }
}

/** A request held for an answer: the only event that names both its call and its request id. */
function held(params: { requestId: string; toolCallId: string }): RunnerEvent {
	const { requestId, toolCallId } = params
	const request = { sessionId: 'session-a', toolCall: { toolCallId }, options: [] }
	return { kind: 'permission-asked', requestId, request }
}

/** The answer of a held request, from outside or from the runner: it names no call. */
function answered(params: {
	requestId: string
	decision: 'allow' | 'reject' | 'cancelled'
	by?: 'outside' | 'runner'
}): RunnerEvent {
	const { requestId, decision, by = 'outside' } = params
	return { kind: 'permission-answered', requestId, decision, by }
}

/** The answer of the rule: the request is never announced, the answer names the call. */
function ruled(params: {
	requestId: string
	toolCallId: string
	decision: 'allow' | 'reject'
}): RunnerEvent {
	const { requestId, toolCallId, decision } = params
	return { kind: 'permission-answered', requestId, decision, by: 'rule', toolCallId }
}

/** A watch on a session that hands over `events`: the call it found and how often it cancelled the turn. */
function watchedOf(events: readonly RunnerEvent[]) {
	return watchedOn({ events, profile: 'claude-code' })
}

/** `watchedOf` on an agent of `profile`. */
function watchedOn(params: { events: readonly RunnerEvent[]; profile: VendorProfileId }) {
	const { events, profile } = params
	let hear: (event: RunnerEvent) => void = () => undefined
	let cancels = 0
	const session = {
		subscribe({ listener }: { listener: (event: RunnerEvent) => void }) {
			hear = listener
			return () => undefined
		},
		async cancel() {
			cancels += 1
		},
	} as unknown as RunnerSession
	const connection = { agent: { profile } } as unknown as AgentConnection

	const watch = unaskedWatchOf({ session, connection, clock: createFakeClock() })
	for (const event of events) hear(event)
	const found = watch.unasked()
	watch.stop()
	return { found, cancels }
}

const COMMAND = opened({ toolCallId: 'call-a', kind: 'execute' })
const COMPLETED = closed({ toolCallId: 'call-a', status: 'completed' })
const NONE = { found: undefined, cancels: 0 }
const FAILED_LS = failedWith({
	toolName: 'Bash',
	rawOutput: 'Exit code 1\nls: missing-folder: No such file or directory',
})

const DENIAL = 'Permission to use Bash with command git stash list has been denied.'

/** The two updates of a command a rule denied with no request: the first fails it, the second marks it. */
const DENIED_COMMAND: readonly RunnerEvent[] = [
	{
		kind: 'update',
		update: {
			sessionUpdate: 'tool_call_update',
			toolCallId: 'call-a',
			status: 'failed',
			content: [
				{ type: 'content', content: { type: 'text', text: `Permission denied: ${DENIAL}` } },
			],
			_meta: {
				claudeCode: {
					toolName: 'Bash',
					toolResponse: { decisionReasonType: 'subcommandResults', message: DENIAL },
				},
			},
		},
	},
	{
		kind: 'update',
		update: {
			sessionUpdate: 'tool_call_update',
			toolCallId: 'call-a',
			rawOutput: DENIAL,
			_meta: { claudeCode: { toolName: 'Bash', nonExecutionKind: 'permission-rule' } },
		},
	},
]

/** One call of `kind` found, and the turn cancelled once. */
function foundOf(kind: string) {
	return { found: { kind }, cancels: 1 }
}

describe('unaskedWatchOf: a completed call -> found unless the last answer heard for it allows it', () => {
	it.each<{ name: string; events: readonly RunnerEvent[]; expected: unknown }>([
		{
			name: 'a command refused by the rule completes -> found, execute',
			events: [
				COMMAND,
				ruled({ requestId: 'permission-1', toolCallId: 'call-a', decision: 'reject' }),
				COMPLETED,
			],
			expected: foundOf('execute'),
		},
		{
			name: 'a command held and refused from outside completes -> found, execute',
			events: [
				COMMAND,
				held({ requestId: 'permission-1', toolCallId: 'call-a' }),
				answered({ requestId: 'permission-1', decision: 'reject' }),
				COMPLETED,
			],
			expected: foundOf('execute'),
		},
		{
			name: 'a command held and closed cancelled by the runner completes -> found, execute',
			events: [
				COMMAND,
				held({ requestId: 'permission-1', toolCallId: 'call-a' }),
				answered({ requestId: 'permission-1', decision: 'cancelled', by: 'runner' }),
				COMPLETED,
			],
			expected: foundOf('execute'),
		},
		{
			name: 'a command held with no answer yet completes -> found, execute',
			events: [COMMAND, held({ requestId: 'permission-1', toolCallId: 'call-a' }), COMPLETED],
			expected: foundOf('execute'),
		},
		{
			name: 'a read refused by the rule completes -> found, read',
			events: [
				opened({ toolCallId: 'call-a', kind: 'read' }),
				ruled({ requestId: 'permission-1', toolCallId: 'call-a', decision: 'reject' }),
				COMPLETED,
			],
			expected: foundOf('read'),
		},
		{
			name: 'one call asked twice, allowed then refused, completes -> found, execute',
			events: [
				COMMAND,
				ruled({ requestId: 'permission-1', toolCallId: 'call-a', decision: 'allow' }),
				ruled({ requestId: 'permission-2', toolCallId: 'call-a', decision: 'reject' }),
				COMPLETED,
			],
			expected: foundOf('execute'),
		},
		{
			name: 'one call asked twice, refused then allowed, completes -> none',
			events: [
				COMMAND,
				ruled({ requestId: 'permission-1', toolCallId: 'call-a', decision: 'reject' }),
				ruled({ requestId: 'permission-2', toolCallId: 'call-a', decision: 'allow' }),
				COMPLETED,
			],
			expected: NONE,
		},
		{
			name: 'two calls held at once, the refusal of one heard after the allow of the other -> none',
			events: [
				COMMAND,
				opened({ toolCallId: 'call-b', kind: 'execute' }),
				held({ requestId: 'permission-1', toolCallId: 'call-a' }),
				held({ requestId: 'permission-2', toolCallId: 'call-b' }),
				answered({ requestId: 'permission-2', decision: 'allow' }),
				answered({ requestId: 'permission-1', decision: 'reject' }),
				closed({ toolCallId: 'call-a', status: 'failed' }),
				closed({ toolCallId: 'call-b', status: 'completed' }),
			],
			expected: NONE,
		},
		{
			name: 'an allow heard before its request, as from a reader that answers at once, completes -> none',
			events: [
				COMMAND,
				answered({ requestId: 'permission-1', decision: 'allow' }),
				held({ requestId: 'permission-1', toolCallId: 'call-a' }),
				COMPLETED,
			],
			expected: NONE,
		},
		{
			name: 'a refusal heard before its request completes -> found, execute',
			events: [
				COMMAND,
				answered({ requestId: 'permission-1', decision: 'reject' }),
				held({ requestId: 'permission-1', toolCallId: 'call-a' }),
				COMPLETED,
			],
			expected: foundOf('execute'),
		},
	])('$name', ({ events, expected }) => {
		expect(watchedOf(events)).toEqual(expected)
	})
})

describe('unaskedWatchOf: a failed call -> found only for a shell command that ran and was never asked for', () => {
	it.each<{
		name: string
		events: readonly RunnerEvent[]
		profile: VendorProfileId
		expected: unknown
	}>([
		{
			name: 'a command never asked for fails with its exit code -> found, execute',
			events: [COMMAND, FAILED_LS],
			profile: 'claude-code',
			expected: foundOf('execute'),
		},
		{
			name: 'a command allowed by the rule fails with its exit code -> none',
			events: [
				COMMAND,
				ruled({ requestId: 'permission-1', toolCallId: 'call-a', decision: 'allow' }),
				FAILED_LS,
			],
			profile: 'claude-code',
			expected: NONE,
		},
		{
			name: 'a command a rule denied with no request, its two updates -> none',
			events: [COMMAND, ...DENIED_COMMAND],
			profile: 'claude-code',
			expected: NONE,
		},
		{
			name: 'an edit never asked for, refused on its input -> none',
			events: [
				opened({ toolCallId: 'call-a', kind: 'edit' }),
				failedWith({
					toolName: 'Edit',
					rawOutput: '<tool_use_error>File has not been read yet.</tool_use_error>',
				}),
			],
			profile: 'claude-code',
			expected: NONE,
		},
		{
			name: 'a command never asked for fails on an agent of the generic profile -> none',
			events: [COMMAND, FAILED_LS],
			profile: 'acp-generic',
			expected: NONE,
		},
	])('$name', ({ events, profile, expected }) => {
		expect(watchedOn({ events, profile })).toEqual(expected)
	})
})
