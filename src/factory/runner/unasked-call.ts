/** The one judge of a tool call that ran without permission. */
import { UNASKED_KINDS } from './unasked-call.constants.ts'

import type { AcpSessionUpdate } from './runner.types.ts'
import type { HeardRequest, ToolUpdate, UnaskedCall } from './unasked-call.types.ts'

/** The update as one of a tool call; undefined when it is of something else. */
export function toolUpdateOf(params: {
	update: AcpSessionUpdate
	index: number
}): ToolUpdate | undefined {
	const { update, index } = params
	const { sessionUpdate, toolCallId, kind, status } = update
	if (sessionUpdate !== 'tool_call' && sessionUpdate !== 'tool_call_update') return undefined
	return { index, id: String(toolCallId), kind, status }
}

/** Every kind a call states over all its updates: the closing one may carry none. */
function kindsOf(params: { updates: readonly ToolUpdate[]; id: string }): string[] {
	const stated = params.updates.flatMap(function statedKind({ id, kind }) {
		return id !== params.id || kind === undefined || kind === null ? [] : [String(kind)]
	})
	return [...new Set(stated)]
}

/** Whether the call may run with no request: it states a kind, and every kind it states only looks. */
export function isExemptCall(params: { updates: readonly ToolUpdate[]; id: string }): boolean {
	const kinds = kindsOf(params)
	return kinds.length > 0 && kinds.every((kind) => UNASKED_KINDS.includes(kind))
}

/**
 * The first call that ran and that no one allowed; undefined when there is none. A call ran when it completed, or
 * failed after running. The last request or answer heard for it before that counts, whatever its kind; with none
 * heard, only a call that only looks may run.
 */
export function unaskedCallOf(params: {
	updates: readonly ToolUpdate[]
	heard: readonly HeardRequest[]
}): UnaskedCall | undefined {
	const { updates, heard } = params
	const unasked = updates.find(function ranWithoutPermission({ id, status, index, ranAndFailed }) {
		if (status !== 'completed' && ranAndFailed !== true) return false
		const last = heard.filter((request) => request.id === id && request.index < index).at(-1)
		if (last === undefined) return !isExemptCall({ updates, id })
		return last.isWithheld === true
	})
	if (unasked === undefined) return undefined
	return { kind: kindsOf({ updates, id: unasked.id }).join(', ') || 'none' }
}
