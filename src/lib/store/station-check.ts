import { errorTextOf } from '../error-reason.ts'
import { objectRouteLineOf } from './object-route.ts'

import type { UnreadRefusalParams } from './object-route.types.ts'

/** The lines of a refusal over a failed read: its head, the route, and the way out when git's words name one. */
export function unreadRefusalLines(params: UnreadRefusalParams): string[] {
	const { head, route } = params
	const objectRoute = objectRouteLineOf(params)
	return [head, route, ...(objectRoute === undefined ? [] : [objectRoute])]
}

/**
 * The one `catch` of the station checks: a check that throws answers `unread`, with the error's message as a person
 * reads it (`errorTextOf`), and never passes in silence.
 */
export function stationCheckOf<Answer>(params: {
	make: () => Answer
	/** The lines of the refusal, from the message of the read that failed. */
	unreadLinesOf: (problem: string) => string[]
}): Answer | { kind: 'unread'; lines: string[] } {
	try {
		return params.make()
	} catch (error) {
		const problem = errorTextOf(error)
		return { kind: 'unread', lines: params.unreadLinesOf(problem) }
	}
}
