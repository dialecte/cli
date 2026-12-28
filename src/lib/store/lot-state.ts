import { openReopenOf } from './reopen-state.ts'
import { CLOSED_STATES, TERMINAL_STATES } from './store.constants.ts'

/**
 * The one pure function every state of a lot comes from (33S section 4): the records on disk in, the state out,
 * first match wins. No file read, no clock, no process.
 */
import type { LotStatusQuestionRecord } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { LotStateInput, LotStateName, LotStateReport } from './store.types.ts'

/** Whether a lot in `state` is closed: it keeps nothing and holds no scope (`CLOSED_STATES`). Pure. */
export function isClosedState(state: string): boolean {
	return CLOSED_STATES.some((closed) => closed === state)
}

/** Whether a lot in `state` takes no more work: no question, answer, scope or risk change (`TERMINAL_STATES`). Pure. */
export function isTerminalState(state: string): boolean {
	return TERMINAL_STATES.some((terminal) => terminal === state)
}

/** The state of a lot, derived from its records (33S section 4, first match wins). Pure. */
export function lotState(input: LotStateInput): LotStateReport {
	const last = input.transitions.at(-1)
	const asked = askedAndUnanswered(input)
	const { state, fromEntry } = stateOf({ input, hasOpenQuestion: asked.length > 0 })
	const reopen = state === 'working' ? openReopenOf(input) : undefined
	return {
		state,
		since: sinceOf({ input, fromEntry }),
		limit: last?.cause.kind === 'limit',
		openQuestions: isTerminalState(state) ? [] : asked,
		...(reopen?.reopened !== undefined && {
			reopened: {
				at: reopen.at,
				reason: reopen.cause.reason,
				number: reopen.reopened.number,
				head: reopen.reopened.head,
				round: reopen.reopened.round,
			},
		}),
	}
}

/**
 * Whether `abandoned.json` is the only evidence of `canceled` (no registry entry `abandoned` or `committed`, no
 * `canceled` transition, no live run marker): the residual seam of row 2, where a reader re-reads once after a
 * pause before acting (33S section 4). Pure.
 */
export function isCanceledByMarkerOnly(input: LotStateInput): boolean {
	const entryState = input.registryEntry?.state
	return (
		input.abandonedMarker !== undefined &&
		input.runMarker === undefined &&
		entryState !== 'abandoned' &&
		entryState !== 'committed' &&
		input.transitions.at(-1)?.state !== 'canceled'
	)
}

/** The state, and whether the registry entry is what decided it. */
function stateOf(params: { input: LotStateInput; hasOpenQuestion: boolean }): {
	state: LotStateName
	fromEntry: boolean
} {
	const { input } = params
	const last = input.transitions.at(-1)
	const entryState = input.registryEntry?.state
	// abandoned.json alone is taken back while a live run crosses it (the run is about to remove it)
	const abandonedByMarker = input.abandonedMarker !== undefined && input.runMarker === undefined
	if (entryState === 'committed') return { state: 'committed', fromEntry: true }
	// a merge is final: the lot's landed fact makes it committed whatever its entry or transitions say next
	if (input.landed !== undefined) return { state: 'committed', fromEntry: false }
	if (entryState === 'abandoned') return { state: 'canceled', fromEntry: true }
	if (last?.state === 'canceled' || abandonedByMarker)
		return { state: 'canceled', fromEntry: false }
	if (last?.state === 'failed') return { state: 'failed', fromEntry: false }
	if (params.hasOpenQuestion) return { state: 'input-required', fromEntry: false }
	// the latest reopen or ready mark decides: a reopen not followed by a ready mark reads working
	if (openReopenOf(input) !== undefined) return { state: 'working', fromEntry: false }
	if (entryState === 'pending') return { state: 'ready', fromEntry: true }
	if (last?.state === 'ready') return { state: 'ready', fromEntry: false }
	return { state: 'working', fromEntry: false }
}

/** The last transition's `at` (the lot's creation without one); the entry's `written` when later and it decided. */
function sinceOf(params: { input: LotStateInput; fromEntry: boolean }): string {
	const { input } = params
	const at = input.transitions.at(-1)?.at ?? input.identity.created
	const written = input.registryEntry?.written
	if (!params.fromEntry || written === undefined) return at
	return Date.parse(written) > Date.parse(at) ? written : at
}

/** The questions asked by a transition whose answer is not recorded, in the order they were asked. */
function askedAndUnanswered(input: LotStateInput): LotStatusQuestionRecord[] {
	const answered = new Set(input.answers.map((answer) => answer.question))
	return input.transitions.flatMap(function openQuestionOf(transition): LotStatusQuestionRecord[] {
		const { question } = transition
		return question && !answered.has(question.id) ? [question] : []
	})
}
