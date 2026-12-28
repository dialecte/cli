import { isRecord } from '../is-record.ts'
import { permissionDecisionOf, permissionOptionOf } from './permission-choice.ts'

import type { JsonRpcAnswer } from './json-rpc.types.ts'
import type { PermissionDesk, HeldPermission } from './permission-desk.types.ts'
import type {
	AnswerResult,
	PendingPermission,
	PermissionOutcome,
	PermissionRequest,
	PermissionRule,
	RunnerEvent,
} from './runner.types.ts'

/**
 * The permission requests of one session: answered by the rule, or held under a runner id for an outside answer
 * (R16), and all closed `cancelled` by the runner on cancel (R17).
 */
export function permissionDeskOf(params: {
	sessionId: string
	rule: PermissionRule
	emit(event: RunnerEvent): void
}): PermissionDesk {
	const { sessionId, rule, emit } = params
	const held = new Map<string, HeldPermission>()
	let counter = 0

	/** Answers a held request and closes its entry. */
	function settle(params: {
		requestId: string
		by: 'outside' | 'runner'
		outcomeOf(request: PermissionRequest): PermissionOutcome
	}): boolean {
		const { requestId, by, outcomeOf } = params
		const entry = held.get(requestId)
		if (entry === undefined) return false
		held.delete(requestId)
		const { request } = entry
		entry.resolve(answeredWith({ emit, requestId, request, outcome: outcomeOf(request), by }))
		return true
	}

	return {
		request({ params: requestParams }) {
			const request = permissionRequestOf({ sessionId, params: requestParams })
			const requestId = `permission-${++counter}`
			const { decision, because } = rule({ request })
			if (decision !== 'ask') {
				const outcome = permissionOptionOf({ options: request.options, decision })
				const answer = answeredWith({
					emit,
					requestId,
					request,
					outcome,
					by: 'rule',
					because,
				})
				return Promise.resolve(answer)
			}
			return new Promise<JsonRpcAnswer>(function hold(resolve) {
				held.set(requestId, { request, resolve })
				emit({
					kind: 'permission-asked',
					requestId,
					request,
					...(because !== undefined && { because }),
				})
			})
		},
		answer({ requestId, decision }): AnswerResult {
			const answered = settle({
				requestId,
				by: 'outside',
				outcomeOf: (request) => permissionOptionOf({ options: request.options, decision }),
			})
			return { kind: answered ? 'answered' : 'not-pending' }
		},
		pending(): readonly PendingPermission[] {
			return [...held].map(function pendingOf([requestId, entry]) {
				return { requestId, request: entry.request }
			})
		},
		cancelAll() {
			for (const requestId of held.keys())
				settle({ requestId, by: 'runner', outcomeOf: () => ({ outcome: 'cancelled' }) })
		},
		clear() {
			held.clear()
		},
	}
}

/** The answer sent to the agent, and the event that tells the readers what it decided and who decided. */
function answeredWith(params: {
	emit(event: RunnerEvent): void
	requestId: string
	request: PermissionRequest
	outcome: PermissionOutcome
	by: 'rule' | 'outside' | 'runner'
	because?: string
}): JsonRpcAnswer {
	const { emit, requestId, request, outcome, by, because } = params
	// a request answered by the rule is never announced as asked: its answer names the call
	const { toolCallId } = request.toolCall
	emit({
		kind: 'permission-answered',
		requestId,
		decision: permissionDecisionOf({ options: request.options, outcome }),
		by,
		...(because !== undefined && { because }),
		...(by === 'rule' && typeof toolCallId === 'string' && { toolCallId }),
	})
	return { result: { outcome } }
}

/** A `session/request_permission` as data; a field the agent left out or mistyped is empty (so the answer fails closed). */
function permissionRequestOf(params: { sessionId: string; params: unknown }): PermissionRequest {
	const fields = isRecord(params.params) ? params.params : {}
	const options = Array.isArray(fields.options) ? fields.options : []
	return {
		sessionId: params.sessionId,
		toolCall: isRecord(fields.toolCall) ? fields.toolCall : {},
		options: options.flatMap(function optionOf(option: unknown) {
			if (!isRecord(option)) return []
			const { optionId, name, kind } = option
			if (typeof optionId !== 'string' || typeof name !== 'string' || typeof kind !== 'string')
				return []
			return [{ optionId, name, kind }]
		}),
	}
}
