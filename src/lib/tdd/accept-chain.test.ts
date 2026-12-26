/** `readAcceptances` over a move: the accept of a case that left the change counts for the case it moved to. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	BODY_C,
	BODY_C_EDITED,
	CARRY_REASON,
	CASE_A,
	CASE_C,
	LABEL_A,
	LABEL_C,
	MOVE_A_TO_B,
	MOVE_A_TO_C,
	MOVE_B_TO_C,
	OWN_REASON,
} from '../../../test/accept-chain.constants.ts'
import { OTHER_HASH, PERSON } from '../../../test/accept-standing-fixtures.constants.ts'
import { acceptLineOf, ledgerOf } from '../../../test/accept-standing-fixtures.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { CHANGE_UNKNOWN } from './accept-chain.constants.ts'
import { appendAcceptLine } from './accept-evidence.ts'
import { readAcceptances } from './lot-declaration.ts'
import { caseHashOfBody } from './select-cases.ts'
import { UNVERIFIED_WHY } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { DeclaredCaseEntry, LotMovedEntry, TestCaseId } from './tdd.types.ts'

/** A package root whose lot file declares the accepts of `cases`, each with the reason of its row. */
function rootAccepting(cases: Array<{ case: string; reason: string }>): string {
	const root = temporaryFolder('dialecte-accept-chain-')
	mkdirSync(join(root, '.dialecte'))
	writeFileSync(join(root, '.dialecte/lot.json'), JSON.stringify({ accept: cases }))
	return root
}

/** The lot store holding a person's accept line of `label` at `caseHash` (signed by the fixture's person). */
function storeAccepting(params: { label: string; caseHash: string }): string {
	const lotFolder = temporaryFolder('dialecte-accept-chain-store-')
	appendAcceptLine({
		lotFolder,
		line: {
			...acceptLineOf({ evidence: 'person', caseHash: params.caseHash }),
			case: params.label,
		},
	})
	return lotFolder
}

/** C as a run reads it: its own case hash over `body`. */
function currentOfC(
	body: string,
): ReadonlyMap<string, { testCase: TestCaseId; current: { caseHash: string } }> {
	return new Map([
		[
			LABEL_C,
			{ testCase: CASE_C, current: { caseHash: caseHashOfBody({ name: CASE_C.name, body }) } },
		],
	])
}

/** The test call a run reads: C holds `body`; A has left the change, so no other case has a call now. */
function bodyOfC(body: string): (testCase: TestCaseId) => string | undefined {
	return function bodyOfCase(testCase) {
		return testCase.file === CASE_C.file && testCase.name === CASE_C.name ? body : undefined
	}
}

/** What a person's accept of A reads as when A is the signer's fixture person. */
const PERSON_EVIDENCE = `person ${PERSON}`

type CarryRow = {
	moves: LotMovedEntry[]
	/** The body C holds now. */
	body: string
	expected: DeclaredCaseEntry[]
}

/** A's accept was signed at A's name over `BODY_C` (the call that moved). */
const SOURCE_HASH = caseHashOfBody({ name: CASE_A.name, body: BODY_C })

const CARRY_ROWS: Record<string, CarryRow> = {
	'a person accept of A, no red, moved to C → C counts it, signer kept': {
		moves: [MOVE_A_TO_C],
		body: BODY_C,
		expected: [
			{ case: LABEL_C, reason: CARRY_REASON, evidence: PERSON_EVIDENCE, carriedFrom: LABEL_A },
		],
	},
	'the same through A->B->C → C counts the accept of A': {
		moves: [MOVE_A_TO_B, MOVE_B_TO_C],
		body: BODY_C,
		expected: [
			{ case: LABEL_C, reason: CARRY_REASON, evidence: PERSON_EVIDENCE, carriedFrom: LABEL_A },
		],
	},
	"the same with C's call edited → the carried entry is unverified, other-version": {
		moves: [MOVE_A_TO_C],
		body: BODY_C_EDITED,
		expected: [
			{
				case: LABEL_C,
				reason: CARRY_REASON,
				carriedFrom: LABEL_A,
				unverified: UNVERIFIED_WHY.caseChanged,
				unverifiedKind: 'other-version',
			},
		],
	},
}

describe('readAcceptances over a move', () => {
	for (const [name, row] of Object.entries(CARRY_ROWS))
		it(name, () => {
			const root = rootAccepting([{ case: LABEL_A, reason: CARRY_REASON }])
			const lotFolder = storeAccepting({ label: LABEL_A, caseHash: SOURCE_HASH })

			const read = readAcceptances({
				root,
				lotFolder,
				current: currentOfC(row.body),
				ledger: ledgerOf([]),
				moves: row.moves,
				bodyOf: bodyOfC(row.body),
				inChange: [CASE_C],
			})

			expect(read).toEqual(row.expected)
		})

	it("A and C both hold an accept entry → C's own wins even unverified, A's is dropped", () => {
		const root = rootAccepting([
			{ case: LABEL_A, reason: CARRY_REASON },
			{ case: LABEL_C, reason: OWN_REASON },
		])
		const lotFolder = storeAccepting({ label: LABEL_A, caseHash: SOURCE_HASH })
		appendAcceptLine({
			lotFolder,
			line: { ...acceptLineOf({ evidence: 'person', caseHash: OTHER_HASH }), case: LABEL_C },
		})

		const read = readAcceptances({
			root,
			lotFolder,
			current: currentOfC(BODY_C),
			ledger: ledgerOf([]),
			moves: [MOVE_A_TO_C],
			bodyOf: bodyOfC(BODY_C),
			inChange: [CASE_C],
		})

		expect(read).toEqual([
			{
				case: LABEL_C,
				reason: OWN_REASON,
				unverified: UNVERIFIED_WHY.caseChanged,
				unverifiedKind: 'other-version',
			},
		])
	})

	it('A kept in the change as a copy → nothing carried, A keeps its own entry', () => {
		const root = rootAccepting([{ case: LABEL_A, reason: CARRY_REASON }])
		const lotFolder = storeAccepting({ label: LABEL_A, caseHash: SOURCE_HASH })

		// A is in the change listing only: the run read no case of A, so absence is judged from the listing
		const read = readAcceptances({
			root,
			lotFolder,
			current: currentOfC(BODY_C),
			ledger: ledgerOf([]),
			moves: [MOVE_A_TO_C],
			bodyOf: bodyOfC(BODY_C),
			inChange: [CASE_A, CASE_C],
		})

		expect(read).toEqual([
			{
				case: LABEL_A,
				reason: CARRY_REASON,
				unverified: UNVERIFIED_WHY.notRead,
				unverifiedKind: 'not-read',
			},
		])
	})

	it('no listing of the change is known → nothing carried, A keeps its own entry (fails closed)', () => {
		const root = rootAccepting([{ case: LABEL_A, reason: CARRY_REASON }])
		const lotFolder = storeAccepting({ label: LABEL_A, caseHash: SOURCE_HASH })

		const read = readAcceptances({
			root,
			lotFolder,
			current: currentOfC(BODY_C),
			ledger: ledgerOf([]),
			moves: [MOVE_A_TO_C],
			bodyOf: bodyOfC(BODY_C),
			inChange: CHANGE_UNKNOWN,
		})

		expect(read).toEqual([
			{
				case: LABEL_A,
				reason: CARRY_REASON,
				unverified: UNVERIFIED_WHY.notRead,
				unverifiedKind: 'not-read',
			},
		])
	})
})
