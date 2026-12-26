import type { CaseStatusLine } from './tdd.types.ts'

/** One changed test file and the kinds (case statuses or red judgements) its cases hold. */
export type ChangedTestFile = { file: string; kinds: readonly string[] }

/** What `acceptedOnlyHelpersOf` reads: the changed test files, the helpers left unfrozen and the dependency reader. */
export type AcceptedOnlyHelpersParams = {
	root: string
	/** The code helpers that differ from their last freeze, in the caller's order. */
	unfrozen: readonly string[]
	/** Every changed test file with the kinds of its cases. */
	files: readonly ChangedTestFile[]
	/** The test code a test file depends on. */
	dependenciesOf: (file: string) => readonly string[]
}

/** What `acceptedOnlyHelperLinesOf` reads: the case lines (with their notes) and the unfrozen helpers. */
export type AcceptedOnlyHelperLinesParams = {
	cases: readonly CaseStatusLine[]
	unfrozen: readonly string[]
}

/** What `helpersOutsideRunOf` reads: the helpers left unfrozen, the changed test files and which of them the run holds. */
export type HelpersOutsideRunParams = {
	root: string
	/** The test code that differs from its last freeze after the run, in the caller's order. */
	unfrozen: readonly string[]
	/** Every changed test file. */
	files: readonly string[]
	/** The test file is one of the run's. */
	inRun: (file: string) => boolean
	/** The test code a test file depends on. */
	dependenciesOf: (file: string) => readonly string[]
}

/** An unfrozen helper and the changed test files depending on it that the run does not hold. */
export type HelperOutsideRun = { file: string; outside: string[] }

/** What `unfrozenHelpersNoteOf` says: the helpers a counting `revised` entry names and those none names. */
export type UnfrozenHelpersNoteParams = {
	named: readonly string[]
	unnamed: readonly string[]
	/** Whether the run is in a lot's own worktree. */
	inLot: boolean
}
