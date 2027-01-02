/**
 * `standsRed`: whether a case still owes its green on a red that counts (its own, at its call text now, not outdated
 * by a later freeze), asked of the proof of a synthetic ledger.
 */
import { ACCEPT_ENTRY, CASE_PROOF_CASE_TIMEOUT } from '../../../test/case-proof-ledger.constants.ts'
import { proofOfLedger } from '../../../test/case-proof-ledger.ts'
import {
	HELPER,
	HELPER_HASH,
	HELPER_HASH_EDITED,
	OTHER_CASE_HASH,
	T1,
	T1_CUT,
	T1_GREEN,
	T2,
} from '../../../test/outdating-freeze-ledger.constants.ts'
import { freezeOf, receiptOf, retirementOf } from '../../../test/outdating-freeze-ledger.ts'
import { standsRed } from './case-proof.ts'

import { describe, expect, it } from 'vitest'

import type { ProofDeclarations } from './case-proof.types.ts'
import type { TddEntry } from './tdd.types.ts'

const RED = receiptOf({ kind: 'red', at: T1 })
/** The red run's freeze: the case's file and the helper. */
const OWN_FREEZE = freezeOf({ at: T1, files: { [HELPER]: HELPER_HASH } })
const HELPER_EDITED = freezeOf({ at: T2, files: { [HELPER]: HELPER_HASH_EDITED } })
const GREEN = receiptOf({ kind: 'green', at: T1_GREEN })
const ROLLBACK_RED = receiptOf({ kind: 'red', at: T1, flags: ['rollback'] })
const REPEATED_ROLLBACK_RED = receiptOf({ kind: 'red', at: T2, flags: ['rollback'] })
const OTHER_VERSION_RED = receiptOf({ kind: 'red', at: T1, caseHash: OTHER_CASE_HASH })
const ACCEPTED = receiptOf({ kind: 'accepted', at: T2 })

type Row = {
	row: string
	entries: TddEntry[]
	declared?: Partial<ProofDeclarations>
	expected: boolean
}

describe(
	'standsRed: a case stands red only on its own counted red at its text now',
	{ timeout: CASE_PROOF_CASE_TIMEOUT },
	() => {
		it.each<Row>([
			{ row: 'P-1 a red → true', entries: [RED, OWN_FREEZE], expected: true },
			{
				row: 'P-2 a red, then the same case red flagged rollback → true',
				entries: [RED, OWN_FREEZE, REPEATED_ROLLBACK_RED],
				expected: true,
			},
			{
				row: 'P-3 a red flagged rollback only → false',
				entries: [ROLLBACK_RED, OWN_FREEZE],
				expected: false,
			},
			{ row: 'P-4 a red then a green → false', entries: [RED, OWN_FREEZE, GREEN], expected: false },
			{
				row: 'P-5 a red, then a later freeze of the helper at another hash → false',
				entries: [RED, OWN_FREEZE, HELPER_EDITED],
				expected: false,
			},
			{
				row: 'P-6 a red of another version of the case → false',
				entries: [OTHER_VERSION_RED, OWN_FREEZE],
				expected: false,
			},
			{
				row: 'P-7 a red retired by a person → false',
				entries: [RED, OWN_FREEZE],
				declared: { retired: [retirementOf(T1_CUT)] },
				expected: false,
			},
			{
				row: 'P-8 an accepted case → false',
				entries: [ACCEPTED, OWN_FREEZE],
				declared: { acceptances: [ACCEPT_ENTRY] },
				expected: false,
			},
			{
				row: 'P-9 a red then a green, then a later freeze of the helper at another hash → false',
				entries: [RED, OWN_FREEZE, GREEN, HELPER_EDITED],
				expected: false,
			},
		])('$row', ({ entries, declared, expected }) => {
			expect(standsRed({ proof: proofOfLedger({ entries, declared }) })).toBe(expected)
		})
	},
)
