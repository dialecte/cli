import type { RemovalBy } from '../events/cards-log.types.ts'

/**
 * The lines of an unread removal decision, by the kind of unread: `{why}` then the route. `failed`: the verb that
 * reads again (`{again}`). `damaged`: git reads the data as valid, so only a person's `{anyway}` command goes on.
 */
export const DELETION_TEXTS = {
	failed: '{why}; once git reads it again: {again}',
	damaged:
		'{why}; git reads it as valid, so a run again refuses again; to delete it anyway: {anyway}',
} as const

/**
 * The verb that reads a lot's worktree again, by the verb that ran: `lot close` names a target, `lot prune` a lot, and
 * the sweep, which no one runs by name, routes to `lot close`.
 */
export const WORKTREE_AGAIN_ROUTES = {
	'lot-close': 'dialecte lot close {name}',
	'lot-prune': 'dialecte lot prune {name}',
	'lot-sweep': 'dialecte lot close {name}',
} as const satisfies Record<RemovalBy, string>

/** The routes an unread line ends on. */
export const DELETION_ROUTES = {
	lotPrune: 'dialecte lot prune {lot}',
	worktreePrune: 'dialecte worktree prune',
	deleteBranch: 'cd {main} && git branch -D {branch}',
	removeWorktree: 'cd {main} && git worktree remove --force {worktree}',
} as const

/**
 * The verb that reads a lot's throwaway again, by the verb that ran: `lot close --feature` proves a feature's, and the
 * sweep routes to `lot prune`, which reads one lot whatever its feature holds.
 */
export const THROWAWAY_AGAIN_ROUTES = {
	'lot-close': 'dialecte lot close --feature {feature}',
	'lot-prune': DELETION_ROUTES.lotPrune,
	'lot-sweep': DELETION_ROUTES.lotPrune,
} as const satisfies Record<RemovalBy, string>
