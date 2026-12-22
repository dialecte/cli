// Generated from ci-record.schema.json by npm run schema:generate. Do not edit.

/** A line of ci.jsonl */
export type CiRecord = {
	schema: 1
	at: string
	by: 'review' | 'approve'
	number: number
	head: string
	state: 'green' | 'failing' | 'pending' | 'none'
	checks: readonly {
		name: string
		outcome: 'passed' | 'failing' | 'pending'
		run?: string
		url?: string
	}[]
}
