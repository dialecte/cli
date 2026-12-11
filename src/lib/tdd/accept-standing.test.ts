import {
	ACCEPT_AT,
	NOW_HASH,
	OTHER_HASH,
	RED_AT,
	TEST_CASE,
	FILE,
	LABEL,
	ACCEPT_REASON,
} from '../../../test/accept-standing-fixtures.constants.ts'
import { receiptOf } from '../../../test/accept-standing-fixtures.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import {
	ACCEPT_LANE_ROUTE,
	ACCEPT_PERSON_ROUTE,
	ACCEPT_STANDING_NOTES,
} from './accept-standing.constants.ts'
import { acceptStandingNoteOf, acceptStandingOf } from './accept-standing.ts'
import { UNNAMED_LOT } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { AcceptStanding } from './accept-standing.types.ts'
import type { DeclaredCaseEntry, TddReceipt, UnverifiedKind } from './tdd.types.ts'

const LOT = '0606-cli-ar-accept-names-why-and-route'

/** The entry the lot file holds for the case, backed by the lot store. */
const VERIFIED: DeclaredCaseEntry = {
	case: LABEL,
	reason: ACCEPT_REASON,
	evidence: 'base',
}

/** The entry for the case the store does not back, for `kind`. */
function unverifiedEntry(kind: UnverifiedKind): DeclaredCaseEntry {
	return {
		case: LABEL,
		reason: ACCEPT_REASON,
		unverified: `why of ${kind}`,
		unverifiedKind: kind,
	}
}

const ACCEPTED_NOW = receiptOf({ kind: 'accepted', caseHash: NOW_HASH, at: ACCEPT_AT })
const ACCEPTED_OLD = receiptOf({ kind: 'accepted', caseHash: OTHER_HASH, at: ACCEPT_AT })
const RED_NOW = receiptOf({ kind: 'red', caseHash: NOW_HASH, at: RED_AT })
const GREEN_NOW = receiptOf({ kind: 'green', caseHash: NOW_HASH, at: ACCEPT_AT })

type StandingRow = {
	declared: DeclaredCaseEntry[]
	counting: TddReceipt[]
	proven: boolean
	standing: AcceptStanding
}

const STANDING_ROWS: Record<string, StandingRow> = {
	'no entry names the case → none': {
		declared: [],
		counting: [],
		proven: false,
		standing: 'none',
	},
	'an entry of another case only → none': {
		declared: [{ ...VERIFIED, case: `${FILE}::add > another case` }],
		counting: [],
		proven: false,
		standing: 'none',
	},
	'a verified entry and a counting accepted receipt at the case hash → counts': {
		declared: [VERIFIED],
		counting: [ACCEPTED_NOW],
		proven: false,
		standing: 'counts',
	},
	'a verified entry and no accepted receipt → receipt-not-written': {
		declared: [VERIFIED],
		counting: [],
		proven: false,
		standing: 'receipt-not-written',
	},
	'an entry of kind other-version → other-version': {
		declared: [unverifiedEntry('other-version')],
		counting: [],
		proven: false,
		standing: 'other-version',
	},
	'an entry of kind file-changed → unbacked': {
		declared: [unverifiedEntry('file-changed')],
		counting: [],
		proven: false,
		standing: 'unbacked',
	},
	'an entry of kind no-evidence → unbacked': {
		declared: [unverifiedEntry('no-evidence')],
		counting: [],
		proven: false,
		standing: 'unbacked',
	},
	'an entry of kind no-accept-line → unbacked': {
		declared: [unverifiedEntry('no-accept-line')],
		counting: [],
		proven: false,
		standing: 'unbacked',
	},
	'a verified entry and an accepted receipt of an older case hash only → receipt-not-written': {
		declared: [VERIFIED],
		counting: [ACCEPTED_OLD],
		proven: false,
		standing: 'receipt-not-written',
	},
	'a case its own red then green prove, with an unverified entry → none (proof is checked first)': {
		declared: [unverifiedEntry('other-version')],
		counting: [RED_NOW, GREEN_NOW],
		proven: true,
		standing: 'none',
	},
}

describe('acceptStandingOf: the one classifier of an accept entry', () => {
	for (const [name, row] of Object.entries(STANDING_ROWS))
		it(name, () => {
			expect(
				acceptStandingOf({
					testCase: TEST_CASE,
					caseHash: NOW_HASH,
					declared: row.declared,
					counting: row.counting,
					proven: row.proven,
				}),
			).toBe(row.standing)
		})
})

describe('the notes of an accept that does not count', () => {
	const quotedCase = shellWord(LABEL)
	const personRoute = fillMessage({
		template: ACCEPT_PERSON_ROUTE,
		values: { case: quotedCase, lot: LOT },
	})
	const laneRoute = fillMessage({ template: ACCEPT_LANE_ROUTE, values: { case: quotedCase } })
	const caseHashNote = {
		standing: 'other-version' as const,
		testCase: TEST_CASE,
		lot: LOT,
	}

	it('other-version in the case-hash readers is otherVersionRed with the person route', () => {
		expect(acceptStandingNoteOf(caseHashNote)).toBe(
			fillMessage({
				template: ACCEPT_STANDING_NOTES.otherVersionRed,
				values: { file: FILE, personRoute },
			}),
		)
	})

	for (const part of ['from the main checkout', quotedCase, '--by <who>', `--lot ${LOT}`])
		it(`the person route of the case-hash note holds ${part}`, () => {
			expect(acceptStandingNoteOf(caseHashNote)).toContain(part)
		})

	it('the hook note is otherVersion: the lane route first, then the person fallback', () => {
		expect(acceptStandingNoteOf({ ...caseHashNote, reader: 'hook' })).toBe(
			fillMessage({
				template: ACCEPT_STANDING_NOTES.otherVersion,
				values: { laneRoute, personRoute },
			}),
		)
	})

	it('the lane route of the hook note names the quoted case and no --by', () => {
		expect(laneRoute).not.toContain('--by')
		expect(acceptStandingNoteOf({ ...caseHashNote, reader: 'hook' })).toContain(laneRoute)
	})

	it('the person fallback of the hook note holds --by <who> and the lot', () => {
		expect(acceptStandingNoteOf({ ...caseHashNote, reader: 'hook' })).toContain(personRoute)
	})

	it('receipt-not-written names the case file and the tdd red route', () => {
		expect(
			acceptStandingNoteOf({ standing: 'receipt-not-written', testCase: TEST_CASE, lot: LOT }),
		).toBe(
			fillMessage({
				template: ACCEPT_STANDING_NOTES.receiptNotWritten,
				values: { file: FILE },
			}),
		)
	})

	it('an unnamed lot → UNNAMED_LOT stands in the person route', () => {
		expect(acceptStandingNoteOf({ ...caseHashNote, lot: undefined })).toContain(
			fillMessage({
				template: ACCEPT_PERSON_ROUTE,
				values: { case: quotedCase, lot: UNNAMED_LOT },
			}),
		)
	})
})
