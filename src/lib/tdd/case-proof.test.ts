/**
 * `caseProofOf`, the one reader of where a case stands: its status, proof, last run, the receipts that count and those
 * shown, the freeze that outdated its red; `isProvenAt`, whether its last run passed it at a production.
 */
import {
	ACCEPT_ENTRY,
	CASE_PROOF_CASE_TIMEOUT,
	HELPER_HASH_EDITED_AGAIN,
	NO_EVIDENCE_ACCEPT_ENTRY,
	OTHER_PRODUCTION_HASH,
	OTHER_VERSION_ACCEPT_ENTRY,
	PRODUCTION_HASH,
	REVISED_ENTRY,
	T4,
	UNVERIFIED_REVISED_ENTRY,
} from '../../../test/case-proof-ledger.constants.ts'
import { expectedProofOf, proofOfLedger } from '../../../test/case-proof-ledger.ts'
import {
	FILE_HASH_EDITED,
	HELPER,
	HELPER_HASH,
	HELPER_HASH_EDITED,
	OTHER_CASE_HASH,
	T1,
	T1_CUT,
	T1_GREEN,
	T2,
	T3,
} from '../../../test/outdating-freeze-ledger.constants.ts'
import { freezeOf, receiptOf, retirementOf } from '../../../test/outdating-freeze-ledger.ts'
import { isProvenAt } from './case-proof.ts'
import { RETIRED_SKIP_REASON } from './retired-reds.constants.ts'
import { SKIPPED_RECEIPT_REASONS } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { CaseProof, ProofDeclarations } from './case-proof.types.ts'
import type { TddEntry } from './tdd.types.ts'

const RED = receiptOf({ kind: 'red', at: T1 })
/** The red run's freeze: the case's file and the helper. */
const OWN_FREEZE = freezeOf({ at: T1, files: { [HELPER]: HELPER_HASH } })
const HELPER_EDITED = freezeOf({ at: T2, files: { [HELPER]: HELPER_HASH_EDITED } })
const HELPER_PUT_BACK = freezeOf({ at: T3, files: { [HELPER]: HELPER_HASH } })
const GREEN = receiptOf({ kind: 'green', at: T1_GREEN })
const REFUSED = receiptOf({ kind: 'refused', at: T2 })
const ROLLBACK_RED = receiptOf({ kind: 'red', at: T1, flags: ['rollback'] })
const ACCEPTED = receiptOf({ kind: 'accepted', at: T2 })
const UNCHANGED = receiptOf({ kind: 'unchanged', at: T1 })
const REVISED = receiptOf({ kind: 'revised', at: T3 })
const KEPT = receiptOf({ kind: 'kept', at: T2, flags: ['test code changed around it'] })
const OUTDATING = { index: 2, at: T2, files: [HELPER] }

type Row = {
	row: string
	entries: TddEntry[]
	declared?: Partial<ProofDeclarations>
	caseHash?: string
	expected: CaseProof
}

describe(
	'caseProofOf: a case’s receipts and entries give one proof',
	{ timeout: CASE_PROOF_CASE_TIMEOUT },
	() => {
		it.each<Row>([
			{
				row: 'P-1 no receipt → missing receipt, no proof, no last run',
				entries: [],
				expected: expectedProofOf({}),
			},
			{
				row: 'P-1b a refused receipt only → missing receipt, no proof, the refusal as last run',
				entries: [REFUSED],
				expected: expectedProofOf({
					lastRun: REFUSED,
					counting: [REFUSED],
					shownCounting: [REFUSED],
				}),
			},
			{
				row: 'P-2 red then green → green, the red as proof, the green as last run',
				entries: [RED, OWN_FREEZE, GREEN],
				expected: expectedProofOf({
					status: 'green',
					proof: RED,
					lastRun: GREEN,
					counting: [RED, GREEN],
					shownCounting: [RED, GREEN],
				}),
			},
			{
				row: 'P-3 a rollback red then green → missing receipt, the red skipped, the green as last run',
				entries: [ROLLBACK_RED, OWN_FREEZE, GREEN],
				expected: expectedProofOf({
					lastRun: GREEN,
					counting: [GREEN],
					skipped: [{ receipt: ROLLBACK_RED, reason: SKIPPED_RECEIPT_REASONS.rollback }],
					shownCounting: [GREEN],
					shownSkipped: [{ receipt: ROLLBACK_RED, reason: SKIPPED_RECEIPT_REASONS.rollback }],
				}),
			},
			{
				row: 'P-4 an accepted receipt with a verified entry → accepted',
				entries: [ACCEPTED, OWN_FREEZE],
				declared: { acceptances: [ACCEPT_ENTRY] },
				expected: expectedProofOf({
					status: 'accepted',
					proof: ACCEPTED,
					lastRun: ACCEPTED,
					counting: [ACCEPTED],
					shownCounting: [ACCEPTED],
				}),
			},
			{
				row: 'P-5 an accepted receipt, its entry of another version → missing receipt, shown only',
				entries: [ACCEPTED, OWN_FREEZE],
				declared: { acceptances: [OTHER_VERSION_ACCEPT_ENTRY] },
				expected: expectedProofOf({
					skipped: [{ receipt: ACCEPTED, reason: SKIPPED_RECEIPT_REASONS.undeclared }],
					shownCounting: [ACCEPTED],
				}),
			},
			{
				row: 'P-6 red, green, accepted, its entry without evidence → green, the accept skipped twice over',
				entries: [RED, OWN_FREEZE, GREEN, ACCEPTED],
				declared: { acceptances: [NO_EVIDENCE_ACCEPT_ENTRY] },
				expected: expectedProofOf({
					status: 'green',
					proof: RED,
					lastRun: GREEN,
					counting: [RED, GREEN],
					skipped: [{ receipt: ACCEPTED, reason: SKIPPED_RECEIPT_REASONS.undeclared }],
					shownCounting: [RED, GREEN],
					shownSkipped: [{ receipt: ACCEPTED, reason: SKIPPED_RECEIPT_REASONS.proven }],
				}),
			},
			{
				row: 'P-6b a red, then a revision whose entry is unverified → red, the revision shown only',
				entries: [RED, OWN_FREEZE, REVISED],
				declared: { revisions: [UNVERIFIED_REVISED_ENTRY] },
				expected: expectedProofOf({
					status: 'red',
					proof: RED,
					counting: [RED],
					skipped: [{ receipt: REVISED, reason: SKIPPED_RECEIPT_REASONS.undeclared }],
					shownCounting: [RED, REVISED],
				}),
			},
			{
				row: 'P-11 an unchanged receipt and its freeze → unchanged',
				entries: [UNCHANGED, OWN_FREEZE],
				expected: expectedProofOf({
					status: 'unchanged',
					proof: UNCHANGED,
					lastRun: UNCHANGED,
					counting: [UNCHANGED],
					shownCounting: [UNCHANGED],
				}),
			},
		])('$row', ({ entries, declared, caseHash, expected }) => {
			expect(proofOfLedger({ entries, declared, caseHash })).toEqual(expected)
		})
	},
)

describe(
	'caseProofOf: a red that a later freeze of its test code outdated names that freeze',
	{ timeout: CASE_PROOF_CASE_TIMEOUT },
	() => {
		const outdated = expectedProofOf({
			status: 'red',
			proof: RED,
			counting: [RED],
			shownCounting: [RED],
			outdatedBy: OUTDATING,
		})

		it.each<Row>([
			{
				row: 'P-7 red, its freeze, a sibling’s freeze of the helper at a new hash → that freeze',
				entries: [RED, OWN_FREEZE, HELPER_EDITED],
				expected: outdated,
			},
			{
				row: 'P-8 the helper then put back and frozen again → still the first freeze',
				entries: [RED, OWN_FREEZE, HELPER_EDITED, HELPER_PUT_BACK],
				expected: outdated,
			},
			{
				row: 'P-8b red, its freeze, a later freeze at the same hash → no outdating freeze',
				entries: [RED, OWN_FREEZE, freezeOf({ at: T2, files: { [HELPER]: HELPER_HASH } })],
				expected: expectedProofOf({
					status: 'red',
					proof: RED,
					counting: [RED],
					shownCounting: [RED],
				}),
			},
		])('$row', ({ entries, declared, caseHash, expected }) => {
			expect(proofOfLedger({ entries, declared, caseHash })).toEqual(expected)
		})
	},
)

describe(
	'caseProofOf: a proof that is no red of this version names no outdating freeze',
	{ timeout: CASE_PROOF_CASE_TIMEOUT },
	() => {
		it.each<Row>([
			{
				row: 'P-9 an outdated red, then a revision with its entry → revised',
				entries: [RED, OWN_FREEZE, HELPER_EDITED, REVISED],
				declared: { revisions: [REVISED_ENTRY] },
				expected: expectedProofOf({
					status: 'revised',
					proof: REVISED,
					lastRun: REVISED,
					counting: [RED, REVISED],
					shownCounting: [RED, REVISED],
				}),
			},
			{
				row: 'P-9b a revision, then a later freeze of the helper at a third hash → revised',
				entries: [
					RED,
					OWN_FREEZE,
					HELPER_EDITED,
					REVISED,
					freezeOf({ at: T4, files: { [HELPER]: HELPER_HASH_EDITED_AGAIN } }),
				],
				declared: { revisions: [REVISED_ENTRY] },
				expected: expectedProofOf({
					status: 'revised',
					proof: REVISED,
					lastRun: REVISED,
					counting: [RED, REVISED],
					shownCounting: [RED, REVISED],
				}),
			},
			{
				row: 'P-10 red, green, a flagged kept, a freeze of the helper at a new hash → red',
				entries: [RED, OWN_FREEZE, GREEN, KEPT, HELPER_EDITED],
				expected: expectedProofOf({
					status: 'red',
					proof: RED,
					lastRun: GREEN,
					counting: [RED, GREEN, KEPT],
					shownCounting: [RED, GREEN, KEPT],
				}),
			},
			{
				row: 'P-12 a red and its freeze, retired → missing receipt, the red skipped',
				entries: [RED, OWN_FREEZE],
				declared: { retired: [retirementOf(T1_CUT)] },
				expected: expectedProofOf({
					skipped: [{ receipt: RED, reason: RETIRED_SKIP_REASON }],
					shownSkipped: [{ receipt: RED, reason: RETIRED_SKIP_REASON }],
				}),
			},
			{
				row: 'P-13 an outdated red of another version of the case → test edited after red',
				entries: [RED, OWN_FREEZE, HELPER_EDITED],
				caseHash: OTHER_CASE_HASH,
				expected: expectedProofOf({
					status: 'test edited after red',
					proof: RED,
					counting: [RED],
					shownCounting: [RED],
				}),
			},
		])('$row', ({ entries, declared, caseHash, expected }) => {
			expect(proofOfLedger({ entries, declared, caseHash })).toEqual(expected)
		})
	},
)

describe(
	'isProvenAt: a case whose last run at its test file now passed is proven at that production only',
	{ timeout: CASE_PROOF_CASE_TIMEOUT },
	() => {
		it.each<{ row: string; entries: TddEntry[]; proven: boolean[] }>([
			{
				row: 'P-2 red then green → proven at the green’s production, at no other',
				entries: [RED, OWN_FREEZE, GREEN],
				proven: [true, false],
			},
			{
				row: 'P-2b a refusal after the green → proven at no production',
				entries: [RED, OWN_FREEZE, GREEN, REFUSED],
				proven: [false, false],
			},
			{
				row: 'P-2c a green taken at other bytes of the test file → proven at no production',
				entries: [RED, OWN_FREEZE, { ...GREEN, testFileHash: FILE_HASH_EDITED }],
				proven: [false, false],
			},
		])('$row', ({ entries, proven }) => {
			expect(
				[PRODUCTION_HASH, OTHER_PRODUCTION_HASH].map((productionHash) =>
					isProvenAt({ proof: proofOfLedger({ entries }), productionHash }),
				),
			).toEqual(proven)
		})
	},
)
