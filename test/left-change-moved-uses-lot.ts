/**
 * More lots of the moved-entry rows: a file move git pairs (R100) with a red on its source, and an entry whose source
 * holds no red. Real verbs only (`lot start`, `tdd red`, `lot moved`) and `git mv`.
 */
import {
	MOVED_FILE_REASON,
	MOVED_PAIR_FILE,
	UNUSED_FROM_FILE,
	UNUSED_REASON,
} from './left-change-moved-lot.constants.ts'
import { recordMoved } from './left-change-moved-lot.ts'
import { MOVED_AT } from './orphaned-reds-lot.constants.ts'
import { redInF } from './orphaned-reds-lot.ts'
import { RETIRE_FILE } from './retire-lot.constants.ts'
import { git } from './scratch-repository.ts'

import type { StrandedLot } from './retire-lot.types.ts'

/**
 * A4 red in `RETIRE_FILE`; the file is renamed with `git mv` to `MOVED_PAIR_FILE` with its bytes kept (git pairs it at
 * 100%), and `lot moved` names the file move: the red of the source rides the entry.
 */
export async function movedPairedBytesKeptLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	git({ root: stranded.lot.worktree, args: ['mv', RETIRE_FILE, MOVED_PAIR_FILE] })
	await recordMoved({
		stranded,
		from: RETIRE_FILE,
		to: MOVED_PAIR_FILE,
		reason: MOVED_FILE_REASON,
		at: MOVED_AT,
	})
	return stranded
}

/** A4 red in `RETIRE_FILE` (which stays listed); a `lot moved` entry names a file holding no red as moved to it. */
export async function movedSourceHoldsNoRedLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	await recordMoved({
		stranded,
		from: UNUSED_FROM_FILE,
		to: RETIRE_FILE,
		reason: UNUSED_REASON,
		at: MOVED_AT,
	})
	return stranded
}
