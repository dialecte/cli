// Generated from lot-renew.schema.json by npm run schema:generate. Do not edit.

/** The answer of lot renew --json */
export type LotRenew = {
	lot: string
	renew: {
		at: string
		reason: string
		due: 'steps' | 'rounds' | null
		forced: boolean
		partial: boolean
		steps: number
		rounds: number
		running: string | null
	}
	written: boolean
	next: string
}
