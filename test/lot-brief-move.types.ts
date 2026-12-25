/** The types of the `lot brief` path-move fixtures (`lot-brief-move.ts`). */
import type { BriefLot } from '../src/lib/store/brief.types.ts'
import type { ChangeRequestLot } from './lot-describe.types.ts'

/** What a move leaves: its exit code, its output lines, and the stored brief's commit entries read after it. */
export type MoveOutcome = { exitCode: number; lines: string[]; lots: BriefLot[] }

/** Where a move runs: the main checkout, the lot's own worktree, or another lot's worktree. */
export type MovePlace = 'main' | 'own-worktree' | 'other-worktree'

/** A started lot to move in: the files its one commit writes beside `src/x.ts`, its entries, scope, and an added scope path. */
export type MoveLotFixture = {
	files: Record<string, string>
	stored: BriefLot[]
	scope: string[]
	added: string
}

/** A move `lot brief` takes: the new entries, the signer, where it runs, the lines printed before the written line. */
export type AcceptedMoveRow = MoveLotFixture & {
	title: string
	moved: BriefLot[]
	by: string
	place: MovePlace
	lines: string[]
}

/** A move `lot brief` refuses: the new entries, the signer, where it runs, the words of its one refusal line. */
export type RefusedMoveRow = MoveLotFixture & {
	title: string
	moved: BriefLot[]
	by: string
	place: MovePlace
	words: string[]
}

/** A lot whose committed set does not read once damaged, and the words a refused move names then. */
export type CommittedSetRow = {
	title: string
	damage: (lot: ChangeRequestLot) => void
	words: (lot: ChangeRequestLot) => string[]
}
