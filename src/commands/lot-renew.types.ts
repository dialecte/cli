import type { SessionRenew } from '../lib/session/lot-session.types.ts'

/** The answer of `lot renew <id> --json` (`lot-renew.schema.json`). */
export type LotRenewJson = {
	lot: string
	renew: SessionRenew & {
		steps: number
		rounds: number
		/** The run of the station open when the renewal was forced; null when none. */
		running: string | null
	}
	/** False when the renewal was already recorded in this session: nothing was written. */
	written: boolean
	next: string
}

/** A call of `lot renew` read: the lot, the reason when given, `--force`, `--json`. */
export type RenewRequest = {
	id: string
	reason: string | undefined
	force: boolean
	json: boolean
}
