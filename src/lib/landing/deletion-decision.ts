/** The one "safe to delete" answer every removal verb decides on: go, lost, or unread. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import { DELETION_TEXTS } from './deletion-decision.constants.ts'

import type { Deletion, DeletionRoutes, LandedChangesRead } from './deletion-decision.types.ts'
import type { LostUnread, LostWorkRead } from './lost-work.types.ts'

/**
 * Whether a removal may go: unread when a read is unread (with its route), go when each lost commit's change landed,
 * else the commits it would lose.
 *
 * @intent never take a read that failed for nothing lost
 * @internal
 */
export function deletionOf(params: {
	/** What the removal would lose. */
	loss: LostWorkRead
	/** Which of those commits' changes the landed tip holds. */
	landed: LandedChangesRead
	routes: DeletionRoutes
}): Deletion {
	const { loss, landed, routes } = params
	if ('unread' in loss) return { unread: unreadLineOf({ unread: loss.unread, routes }) }
	if ('unread' in landed) return { unread: unreadLineOf({ unread: landed.unread, routes }) }
	const lost = loss.lost.filter((one) => !landed.landed.includes(one.commit))
	return lost.length === 0 ? { go: true } : { lost }
}

/**
 * A route's command: `template` filled with each value as one shell word, so a path holding a space cannot break the
 * command a person pastes; a plain value stays as it reads.
 *
 * @intent never print a delete command that would act on another path
 * @internal
 */
export function routeOf(params: { template: string; values: Record<string, string> }): string {
	const words = Object.entries(params.values).map(([name, value]) => [name, shellWord(value)])
	return fillMessage({ template: params.template, values: Object.fromEntries(words) })
}

/** The line an unread read keeps the item with: its why, then the route its kind asks (a `named` why is whole). */
function unreadLineOf(params: { unread: LostUnread; routes: DeletionRoutes }): string {
	const { why, kind } = params.unread
	if (kind === 'named') return why
	return fillMessage({ template: DELETION_TEXTS[kind], values: { why, ...params.routes } })
}
