import type { PackageJson } from '../package-json.types.ts'
import type { TestFailure } from '../tdd/tests-record.types.ts'
import type { GateStep } from './gate-config.types.ts'

/** What the owed files are read from: the open ledger entries, the project claim of the step, and HEAD's files. */
export type OwedFilesParams = {
	failures: readonly TestFailure[]
	/** Whether HEAD holds the file (injected: the reader never calls git). */
	hasFile: (file: string) => boolean
	/** The project names the step's command takes (`testProjectsOf`); absent when the step makes no claim. */
	claim?: readonly string[]
}

/** The owed files of a run, the notes it carries, and the keys it leaves open. */
export type OwedFiles = {
	/** Sorted, unique. */
	files: string[]
	notes: string[]
	/** The keys of a project the claim does not take: not run, still open. */
	leftOpen: string[]
}

/** The step's command whose `--changed` word is to be removed. */
export type WithoutChangedWordParams = { run: string }

/** The command without its bare `--changed`, or the note saying why the step is not rewritten. */
export type WithoutChangedWord = { run: string } | { note: string }

/** What the owed run is built from: the command without `--changed` and the files to append. */
export type ChangedOnlyOwedRunParams = {
	run: string
	files: readonly string[]
}

/** The owed run: the command, the quoted files, the reporter and no-test flags. */
export type ChangedOnlyOwedRun = { run: string }

/** The open ledger entries and whether HEAD holds a file: what the owed files are read from, before any claim. */
export type OwedLedger = Omit<OwedFilesParams, 'claim'>

/** What the owed plans of a run's steps are read from. */
export type OwedPlansParams = {
	steps: readonly GateStep[]
	packageJson: PackageJson
	owed: OwedLedger
}

/** What one changed-only test step runs once more, and the notes it carries. */
export type OwedPlan = {
	/** The command without its `--changed` word; absent when the step is refused. */
	run?: string
	/** The owed files its claim takes; none: no owed run. */
	files: string[]
	/** This step's notes: its refusal, the run-level notes (first step only), the keys no step of the run takes. */
	notes: string[]
}

/** One step's read of the owed files before the run's notes are settled. */
export type OwedDraft = {
	step: GateStep
	run?: string
	files: string[]
	/** The owed keys this step's claim does not take. */
	leftOpen: string[]
	/** The run-level notes of the read (unknown entry, dropped files). */
	runNotes: string[]
	/** Why the step is not rewritten. */
	refusal?: string
}
