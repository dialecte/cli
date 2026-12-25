/** The tip a lot's deleted branch had, from the removals `cards.log` holds. */
import type { Removal } from '../events/cards-log.types.ts'

/** The tip of the last `removing` line that deleted the lot's branch; undefined when there is none. */
export function deletedBranchTipOf(params: {
	removals: readonly Removal[]
	lot: string
	branch: string
}): string | undefined {
	const { removals, lot, branch } = params
	return (
		removals
			.filter(function deletedTheBranch(removal) {
				return (
					removal.item === 'branch' &&
					removal.lot === lot &&
					removal.branch === branch &&
					removal.outcome === 'deleted'
				)
			})
			.at(-1)?.tip ?? undefined
	)
}
