import { DECISIONS_TABLE_HEAD, LEDGER_TABLE_HEAD } from './review-rounds.constants.ts'

/** How long the held child keeps the lot's record lock before it writes its change and frees the lock. */
export const REVIEW_HOLD_MS = 3_500

/** The verb's own finding, and the one the holder writes. */
export const OWN_FINDING = 'the verb finding'
export const HELD_FINDING = 'the held writer finding'
export const FINDING_ARGUMENTS = [
	'--round',
	'1',
	'--severity',
	'blocking',
	'--at',
	'a.ts:1',
] as const

export const LEDGER_TITLE = '# Findings ledger - lot\n\n'
export const DECISIONS_TITLE = '# Decisions - lot\n\n'
export const LEDGER_HEAD = `${LEDGER_TITLE}${LEDGER_TABLE_HEAD}`
export const DECISIONS_HEAD = `${DECISIONS_TITLE}${DECISIONS_TABLE_HEAD}`

/** The decision the holder writes, and the one `lot choice` appends. */
export const HELD_DECISION_ROW = '| held decision | holder | 2026-11-08 |\n'
export const OWN_DECISION = 'own decision'
export const DECISION_AUTHOR = 'someone'
export const DECISION_REASON = 'because'
