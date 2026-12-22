// Generated from scope-change.schema.json by npm run schema:generate. Do not edit.

/** A line of scope-changes.jsonl */
export type ScopeChange = ScopeChangeDropLine | ScopeChangeAddLine | ScopeChangeUndoLine

export type ScopeChangeAddLine = {
	schema: 1
	at: string
	op: 'add'
	paths: readonly string[]
	by: string
	reason: string
}

export type ScopeChangeDropLine = {
	schema: 1
	at: string
	op: 'drop'
	paths: readonly string[]
	by?: string
	reason?: string
}

export type ScopeChangeUndoLine = {
	schema: 1
	at: string
	op: 'undo'
	paths: readonly string[]
}
