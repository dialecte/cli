// Generated from orchestrate-person-lines.schema.json by npm run schema:generate. Do not edit.

/** Dialecte person lines */
export type OrchestratePersonLines = {
	schema: 1
	queue: string
	outcome: 'read' | 'damaged' | 'missing'
	open: number
	closed: number
	drivers: readonly OrchestratePersonLinesDriver[]
	damaged: readonly OrchestratePersonLinesDamaged[]
}

export type OrchestratePersonLinesDamaged = {
	line: number
	code: string
	field?: string
	message: string
}

export type OrchestratePersonLinesDriver = {
	driver: string
	entries: readonly OrchestratePersonLinesEntry[]
}

export type OrchestratePersonLinesEntry = {
	kind: 'line' | 'question'
	lot: string | null
	text: string
	since: string
	lines: readonly number[]
	readiness: null | OrchestratePersonLinesReadiness
}

/**
 * What a person line would do if the person ran it now, judged without running it.
 *
 * - `ready`: the verb would take it (`reasons` empty).
 * - `refused`: the verb would refuse it, or its form is not a line to run; `reasons` holds each reason, one per entry. A line is judged only in the form `cd <absolute path> && <this cli> ...`; a line whose form is refused (no `cd <absolute path> &&`, a character that does not show, a `$`, a backtick or `!`, a second command, a note, a placeholder, other shell syntax, a `.` or `..` in the folder, a missing folder, a command that is not this cli) or that only prints the help has `verb` null.
 * - `unchecked`: the form passed but the verb is not one that is judged; `reasons` is `['not an approve line']`.
 */
export type OrchestratePersonLinesReadiness = {
	state: 'ready' | 'refused' | 'unchecked'
	/** The verb judged; null when none was (a refused form, an unchecked verb). */
	verb: 'approve' | 'design-approve' | null
	reasons: readonly string[]
}
