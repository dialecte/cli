/** The types of the document of one turn. */
import type { OrchestrateGather } from '../../factory/json-schema/generated/orchestrate-gather.schema.generated.ts'

/** A text handed over word for word. */
export type TurnText = {
	part: 'rules' | 'arrived' | 'notes'
	name: string
	hash: string
	text: string
}

/** One open lot, or one whose records cannot be read. */
export type TurnLot =
	| { name: string; state: string; next: string | null; worktree: string | null }
	| { name: string; damaged: true }

/**
 * What the reader of a person line says of it; `form not read` is only for a line without its
 * `cd <absolute path> &&`.
 */
export type TurnReadiness = {
	word: 'ready' | 'refused' | 'unchecked' | 'form not read'
	reasons: readonly string[]
}

/** One line or question of the queue that waits for the person; a question has no readiness. */
export type TurnWaitingEntry = {
	lot: string | null
	kind: 'line' | 'question'
	text: string
	since: string
	readiness: TurnReadiness | null
}

/** The facts of a turn, each read by the engine; `waiting` is absent when no queue was given. */
export type TurnFacts = {
	repository: string
	head: string
	at: string
	changeRequests: OrchestrateGather['changeRequests']
	commits: readonly string[]
	lots: readonly TurnLot[]
	waiting: { entries: readonly TurnWaitingEntry[]; unread: number } | undefined
	machine: { load: number | undefined; diskFree: number | undefined }
}

/** What `turnInputLinesOf` takes: the role's word, the handed texts in their order and the facts. */
export type TurnInputParams = {
	role: string
	texts: readonly TurnText[]
	facts: TurnFacts
}
