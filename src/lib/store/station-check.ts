import { errorTextOf } from '../error-reason.ts'
import { BROKEN_OBJECT_PATTERN, STATION_CHECK_LINES } from './station-check.constants.ts'

/** The lines of a refusal over a failed read: its head, the route, and the way out when git names a broken object. */
export function unreadRefusalLines(params: {
	head: string
	route: string
	problem: string
}): string[] {
	const { head, route, problem } = params
	return [
		head,
		route,
		...(BROKEN_OBJECT_PATTERN.test(problem) ? [STATION_CHECK_LINES.routeObject] : []),
	]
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
