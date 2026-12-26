/** The texts of the rows on the route a refusal names for a ran-green case the base cannot run. */

/** The command the printed route names: its lot, and the case as quoted for a shell. */
export const PRINTED_ROUTE_PATTERN =
	/lot station (\S+) start test-writer --step <n>\): lot revised '([^']+)' <reason>, then tdd red records it revised/

/** Stands for the lot's name where a row cannot know it: replaced by any one word in the pattern. */
export const ANY_LOT_MARK = 'ANYLOT'

/** The reason of the revision a row records from the printed route. */
export const PRINTED_ROUTE_REASON = 'the base cannot run it: it needs the module the lot adds'
