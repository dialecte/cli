/** The reopen a lot reads from its transitions alone: pure, no git and no host (`lotState` imports it). */
import { REOPEN_MARK_KINDS } from './reopen-lot.constants.ts'
import { readTransitions } from './transitions.ts'

import type { ReopenedLanding } from './reopen-lot.types.ts'
import type { Transition } from './store.types.ts'

/** The latest reopen not followed by a ready mark; undefined when none. Pure. */
export function openReopenOf(params: {
	transitions: readonly Transition[]
}): Transition | undefined {
	const latest = params.transitions
		.filter((transition) => REOPEN_MARK_KINDS.some((kind) => kind === transition.cause.kind))
		.at(-1)
	return latest?.cause.kind === 'reopen' ? latest : undefined
}

/** Every reopen round of the lot folder's transitions, in order; none on a read error. */
export function reopenRoundsOf(params: { folder: string }): number[] {
	try {
		return readTransitions({ lotFolder: params.folder }).flatMap(function roundOf(transition) {
			return transition.cause.kind === 'reopen' && transition.reopened !== undefined
				? [transition.reopened.round]
				: []
		})
	} catch {
		return []
	}
}

/** The landing a reopen round supersedes: the reopen transition holding `round`; undefined when it is no reopen round. */
export function reopenOfRound(params: {
	folder: string
	round: number
}): ReopenedLanding | undefined {
	try {
		return readTransitions({ lotFolder: params.folder }).find(
			(transition) =>
				transition.cause.kind === 'reopen' && transition.reopened?.round === params.round,
		)?.reopened
	} catch {
		return undefined
	}
}
