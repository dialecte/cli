import type { RecordingHost } from './land-lot.types.ts'

/** What `reopenWords` builds: the words after `lot station <lot>` of a start with `--reopen`; every part has a default. */
export type ReopenWordsParams = {
	/** The station started; `test-writer` when left out. */
	station?: string
	/** The `--step`; 1 when left out, `null` leaves the option out. */
	step?: number | null
	/** The `--reopen` reason; `REOPEN_REASON` when left out, `null` leaves the option out. */
	reason?: string | null
}

/** A line of the cases that holds placeholders the row leaves open: the template, and the values the row pins. */
export type OutputLine = {
	template: string
	values: Record<string, string>
}

/** What a refused (or failed) start is run with, and what it must leave: exit code, lines, records written, the state. */
export type RefusedStart = {
	lot: { worktree: string; lotFolder: string; name?: string }
	words: string[]
	/** The exit code; 2 when left out. */
	exitCode?: number
	/** The lines the output holds; a function reads records the Given's last move wrote. */
	lines: OutputLine[] | (() => OutputLine[])
	/** The state the lot reads afterwards. */
	state: string
	/** The events and transitions written: none when left out. */
	written?: { events: number; transitions: number }
	/** The recording host the start talks to (a fresh one that must stay untouched when left out), and the calls it must hold. */
	host?: { recording: RecordingHost; calls: string[] }
	/** The Given's last move, run before the start. */
	before?: () => void
	/** Run after the start, whatever it did (a folder made read-only is restored). */
	cleanup?: () => void
}
