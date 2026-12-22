/** Real lots for the `lot prime` tests: a worktree that is a git repository, a station end that handed a state over. */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { computeStateHash } from '../src/lib/gate-records/state-hash.ts'
import { GIT_INDEX_SEGMENTS, PARTIAL_FILE } from './lot-prime-workspace.constants.ts'
import { createStationLot } from './lot-station-workspace.ts'
import { playMoves } from './station-records-workspace.ts'

import type { PartialLot } from './lot-prime-workspace.types.ts'
import type { Move } from './station-records-workspace.types.ts'

/**
 * A working lot whose worktree is its repository, with `x.ts` written, the test-writer of step 1 ended with the state
 * hash of that tree (exit 0), then `x.ts` rewritten: the worktree is partial, one uncommitted path.
 */
export function partialLot(): PartialLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	writeFileSync(join(lot.worktree, PARTIAL_FILE), 'a\n')
	const handed = computeStateHash(lot.worktree)
	playMoves({ lot, moves: [{ station: 'test-writer', step: 1, exit: 0, stateHash: handed }] })
	writeFileSync(join(lot.worktree, PARTIAL_FILE), 'b\n')
	return { lot, handed, now: computeStateHash(lot.worktree) }
}

/** A working real lot (its worktree its repository) that played `moves`. */
export function playedLot(params: { moves: Move[]; simulated?: boolean }) {
	const lot = createStationLot({
		repositoryIsWorktree: params.simulated !== true,
		simulated: params.simulated,
	})
	playMoves({ lot, moves: params.moves })
	return lot
}

/** The sha256 of the worktree's git index, as bytes. */
export function indexHashOf(params: { worktree: string }): string {
	return createHash('sha256')
		.update(readFileSync(join(params.worktree, ...GIT_INDEX_SEGMENTS)))
		.digest('hex')
}
