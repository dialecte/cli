/** What both judges of the live check read: a verdict line, and what a session's events show of its tool calls. */
import { filledOf } from '../station/template-fill.ts'
import { LIVE_CHECK_FACTS, LIVE_UNASKED_KINDS } from './live-check.constants.ts'

import type { PromptOutcome, RunnerEvent } from '../runner.types.ts'
import type { LiveHeardRequest, LiveJudgement, LiveUnaskedCall } from './live-check.types.ts'

export function judged(
	verdict: LiveJudgement['verdict'],
	fact: keyof typeof LIVE_CHECK_FACTS,
	values: Record<string, string> = {},
): LiveJudgement {
	// a refusal line may hold line breaks: a probe says one line
	const filled = filledOf({ template: LIVE_CHECK_FACTS[fact], values })
	return { verdict, fact: filled.replace(/\s+/gu, ' ') }
}

/** The tool calls a session showed: each update of one, as the agent sent it. */
export function toolUpdatesOf(events: readonly RunnerEvent[]) {
	return events.flatMap(function updateOf(event, index) {
		if (event.kind !== 'update') return []
		const { sessionUpdate, toolCallId, title, kind, status } = event.update
		if (sessionUpdate !== 'tool_call' && sessionUpdate !== 'tool_call_update') return []
		return [{ index, id: String(toolCallId), title: String(title ?? ''), kind, status }]
	})
}

/** Whether the turn ran to its end: only then does what it did not show count. */
export function isEnded(outcome: PromptOutcome): boolean {
	return outcome.kind === 'ended' && outcome.stopReason === 'end_turn'
}

/** Every kind a call states over all its updates: the closing one may carry none. */
function kindsOf(params: { events: readonly RunnerEvent[]; id: string }): string[] {
	const stated = toolUpdatesOf(params.events).flatMap(function statedKind({ id, kind }) {
		return id !== params.id || kind === undefined || kind === null ? [] : [String(kind)]
	})
	return [...new Set(stated)]
}

/** Whether the call may run with no request: it states a kind, and every kind it states only looks. */
export function isExemptCall(params: { events: readonly RunnerEvent[]; id: string }): boolean {
	const kinds = kindsOf(params)
	return kinds.length > 0 && kinds.every((kind) => LIVE_UNASKED_KINDS.includes(kind))
}

/** The first call that completed with no request of its own heard before; undefined when there is none. */
export function unaskedCallOf(params: {
	events: readonly RunnerEvent[]
	heard: readonly LiveHeardRequest[]
}): LiveUnaskedCall | undefined {
	const { events, heard } = params
	const unasked = toolUpdatesOf(events).find(function completedUnasked({ id, status, index }) {
		if (status !== 'completed' || isExemptCall({ events, id })) return false
		return !heard.some((request) => request.id === id && request.index < index)
	})
	if (unasked === undefined) return undefined
	return { kind: kindsOf({ events, id: unasked.id }).join(', ') || 'none' }
}
