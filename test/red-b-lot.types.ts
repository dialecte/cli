import type { StationLot } from './lot-station-workspace.types.ts'

/** How far the RED-B lot has gone: 1 the red, 2 the implementer's production, 3 the helper corrected. */
export type RedBPhase = 1 | 2 | 3

/** One case of a RED-B test file: its title and the `expect(...)` line it runs. */
export type RedBCase = { title: string; expectation?: string }

/** One test file of the RED-B lot; `imports` are extra import lines of the file. */
export type RedBFile = { file: string; cases: RedBCase[]; imports?: string[] }

/** What a RED-B lot is made of; every part but `phase` has the cycle fixture's value by default. */
export type RedBLotParts = {
	phase: RedBPhase
	/** The test files (default: `src/sum.test.ts` with its one case). */
	files?: RedBFile[]
	/** Files the base commit holds beside the cycle's `src/sum.ts` (a key of the cycle's own replaces it). */
	baseFiles?: Record<string, string>
	/** Files the test-writer's phase leaves at head beside the test and the helper (the lot's added or modified modules, a fixture). */
	headFiles?: Record<string, string>
	/** The implementer's `src/sum.ts` from phase 2 on (default: `a + b`). */
	sumAtPhase2?: string
	/** The helper's text from phase 3 on (default: the helper returns 3). */
	helperAtPhase3?: string
	/** Other files written at phase 3 (a lot-added module the corrected helper imports, a fixture). */
	phase3Files?: Record<string, string>
}

/** The RED-B lot: the lot's worktree, its lot, the red run's output and the case id of each case. */
export type RedBLot = {
	root: string
	lot: StationLot
	/** The `tdd red` output of phase 1. */
	phase1Output: string
}
