/** The lot entries, hashes and time bound of the ledgers `caseProofOf` is tested on (design G1-PR section 11, rows P). */
import { CASE_FILE, CASE_NAME } from './outdating-freeze-ledger.constants.ts'

import type { DeclaredCaseEntry } from '../src/lib/tdd/tdd.types.ts'

export const CASE_PROOF_CASE_TIMEOUT = 5_000

/** The production of every receipt `receiptOf` builds, and one no receipt was taken at. */
export const PRODUCTION_HASH = 'production-hash'
export const OTHER_PRODUCTION_HASH = 'other-production-hash'

const DECLARED_CASE = `${CASE_FILE}::${CASE_NAME}`
const REASON = 'pins behaviour that already exists'

/** An `accept` entry the lot store backs, and two it does not. */
export const ACCEPT_ENTRY: DeclaredCaseEntry = { case: DECLARED_CASE, reason: REASON }
export const OTHER_VERSION_ACCEPT_ENTRY: DeclaredCaseEntry = {
	...ACCEPT_ENTRY,
	unverified: 'the case changed since it was accepted',
	unverifiedKind: 'other-version',
}
export const NO_EVIDENCE_ACCEPT_ENTRY: DeclaredCaseEntry = {
	...ACCEPT_ENTRY,
	unverified: 'no evidence',
	unverifiedKind: 'no-evidence',
}

/** A `revised` entry the lot store backs. */
export const REVISED_ENTRY: DeclaredCaseEntry = { case: DECLARED_CASE, reason: 'edited at review' }
export const UNVERIFIED_REVISED_ENTRY: DeclaredCaseEntry = {
	...REVISED_ENTRY,
	unverified: 'the lot store holds no line of it',
}

/** A time after every other, and the helper's third hash. */
export const T4 = '2026-12-04T10:00:00.000Z'
export const HELPER_HASH_EDITED_AGAIN = 'helper-hash-3'
