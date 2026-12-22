// Generated from lot-session.schema.json by npm run schema:generate. Do not edit.

/** The answer of lot session start --json */
export type LotSession = {
	lot: string
	session: {
		at: string
		hosts: readonly string[]
	}
	written: boolean
	next: string
}
