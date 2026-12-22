// Generated from keep-decision.schema.json by npm run schema:generate. Do not edit.

/** A line of keep.jsonl */
export type KeepDecision = {
	schema: 1
	at: string
	op: 'keep' | 'unkeep'
	by: string
	reason: string
}
