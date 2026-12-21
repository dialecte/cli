import type { RetiredRed } from './retired-reds.types.ts'
import type {
	LotCaseEntry,
	LotMovedEntry,
	RunCase,
	TddLedger,
	TddTargets,
	TestCaseId,
} from './tdd.types.ts'

/** Why a red-receipted case has no verdict at a green: the shape of its absence, each with its own route. */
export type GreenBalanceReason = 'not-run' | 'left-file' | 'file-changed' | 'project-not-run'

/** A red-receipted case of the run that the run gave no verdict in its project, with its reason. */
export type UnaccountedRed = {
	testCase: TestCaseId
	reason: GreenBalanceReason
}

/** A test file the green runs: its hash now, and whether it moved with its bytes. */
export type GreenBooksFile = {
	file: string
	testFileHash: string
	movedFile: boolean
}

export type UnaccountedRedsParams = {
	ledger: TddLedger
	/** The test files the green runs (the admission's `files`, in their order). */
	files: readonly GreenBooksFile[]
	targets: TddTargets
	/** Every case the run reported, judged or not. */
	cases: readonly RunCase[]
	/** The labels the run accounts for: the judged cases and the duplicate members it lists unjudged. */
	accounted: ReadonlySet<string>
	/** The `moved` entries of the lot file. */
	moves: readonly LotMovedEntry[]
	acceptances: readonly LotCaseEntry[]
	revisions: readonly LotCaseEntry[]
	/** The lot store's retirements of reds, read once per command. */
	retired: readonly RetiredRed[]
	/** The projects this green runs a file in; undefined when the run cannot say (no probe, not a vitest file). */
	projectsRunning: (file: string) => readonly string[] | undefined
}
