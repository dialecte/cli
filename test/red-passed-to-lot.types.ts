import type { RebuiltLot } from './carry-tdd-workspace.types.ts'

/** A lot of a red-passed row: its worktree, and the clock its runs and verbs are dated by. */
export type RedPassedLot = {
	lot: RebuiltLot
	root: string
	now: () => Date
}

export type TestFileParams = {
	/** `[title, call]` of each `it`. */
	cases: ReadonlyArray<readonly [string, string]>
	imports?: readonly string[]
	describe?: string
}
