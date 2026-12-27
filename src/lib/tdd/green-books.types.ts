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
export type GreenBalanceReason =
	| 'not-run'
	| 'left-file'
	| 'left-change'
	| 'file-changed'
	| 'file-open'
	| 'project-not-run'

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
	/**
	 * The package root and the base the change is read against: a ledger file the run did not list is judged left
	 * from its text at the root and at the base.
	 */
	root: string
	base: string
	/** The test files the green runs (the admission's `files`, in their order). */
	files: readonly GreenBooksFile[]
	targets: TddTargets
	/** Every case the run reported, judged or not. */
	cases: readonly RunCase[]
	/** Which cases the run judges; read from the cases, targets and moved files when left out. */
	judged?: (params: { testCase: TestCaseId }) => boolean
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

/** A file the books judge, and whether it left the change (it is not among the run's files). */
export type JudgedFile = { file: GreenBooksFile; left: boolean }
