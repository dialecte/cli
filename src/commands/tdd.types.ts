import type { LiveOutput } from '../lib/progress/step-progress.types.ts'

/** What `runTdd` runs on: the checkout, the command line, and the run's own clock, output and width. */
export type TddRunParams = {
	cwd: string
	argv: string[]
	/** Where the start line (or spinner) of the vitest run goes while it runs. */
	live?: LiveOutput
	/** The time a receipt records. */
	now: () => Date
	/** The width `status --legend` wraps its lines to. Default: 80. */
	columns?: number
	/** Takes the warning of a red or green whose run record could not be written. Default: standard error. */
	warn?: (line: string) => void
}

/** What a red or green answers when its tree moved before its ledger write: the tree-moved line; nothing was recorded. */
export type TddTreeMoved = { treeMoved: string }
