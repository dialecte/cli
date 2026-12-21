/** The types of `dialecte orchestrate person-lines`. */
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { PersonQueueEntry } from '../lib/orchestrator/person-queue.types.ts'

/**
 * What a person line would do if the person ran it now, judged without running it.
 *
 * - `ready`: the verb would take it (`reasons` empty).
 * - `refused`: the verb would refuse it, or its form is not a line to run; `reasons` holds each reason, one per entry.
 *   A line whose form is refused (no `cd <absolute path> &&`, a note, a placeholder, a missing folder) has `verb` null.
 * - `unchecked`: the form passed but the verb is not one that is judged; `reasons` is `['not an approve line']`.
 */
export type LineReadiness = {
	state: 'ready' | 'refused' | 'unchecked'
	/** The verb judged; null when none was (a refused form, an unchecked verb). */
	verb: 'approve' | 'design-approve' | null
	reasons: string[]
}

/** What `orchestratePersonLines` takes: the queue file, the output mode and what the readiness checks may be handed. */
export type OrchestratePersonLinesParams = {
	/** The folder the queue path is relative to. */
	cwd: string
	/** The queue file, absolute or relative to `cwd`. */
	queue: string
	json: boolean
	/** The host the approve lines are judged against; the real one when left out. */
	host?: HostAdapter
	/** The roots shared by every checkout, handed to the design readiness; the system ones when left out. */
	sharedTemporaryRoots?: readonly string[]
}

/** One entry of the `--json` document: the folded entry and what its line would do (null for a question). */
export type PersonLinesJsonEntry = {
	kind: 'line' | 'question'
	lot: string | null
	text: string
	since: string
	lines: number[]
	readiness: LineReadiness | null
}

/** The versioned `--json` document of `orchestrate person-lines` (person-lines.schema.json, schema 1). */
export type PersonLinesJson = {
	schema: 1
	queue: string
	outcome: 'read' | 'damaged' | 'missing'
	open: number
	closed: number
	drivers: { driver: string; entries: PersonLinesJsonEntry[] }[]
	damaged: { line: number; code: string; field?: string; message: string }[]
}

/** One driver's open entries, each with what its line would do (null for a question). */
export type JudgedDriver = {
	driver: string
	entries: { entry: PersonQueueEntry; readiness: LineReadiness | null }[]
}
