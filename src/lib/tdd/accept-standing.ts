/**
 * Where an accept entry of a case stands, and the note a reader shows for it: the one classifier status, red, green,
 * the gate and the commit hook read (design AR). It judges no case: it reads the entries `readAcceptances` verified
 * and the receipts that count, and names the route of an accept that does not count.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import {
	ACCEPT_LANE_ROUTE,
	ACCEPT_PERSON_ROUTE,
	ACCEPT_STANDING_NOTES,
} from './accept-standing.constants.ts'
import { caseLabel } from './case-id.ts'
import { isProvenRedThenGreen } from './counting-receipts.ts'
import { entryNamesCase, unverifiedNoteOf } from './lot-declaration.ts'
import { UNNAMED_LOT } from './tdd.constants.ts'

import type {
	AcceptStanding,
	AcceptStandingNoteParams,
	AcceptStandingParams,
} from './accept-standing.types.ts'
import type { DeclaredCaseEntry, TddReceipt, TestCaseId } from './tdd.types.ts'

/** The standing of the accept entry naming the case: the case's own proof is checked first. */
export function acceptStandingOf(params: AcceptStandingParams): AcceptStanding {
	const { testCase, caseHash, counting } = params
	if (params.proven) return 'none'
	const naming = params.declared.filter((candidate) =>
		entryNamesCase({ entry: candidate.case, testCase, list: 'accept' }),
	)
	// several entries can name one case (a carried one beside another): a verified one speaks for it
	const entry = naming.find((candidate) => candidate.unverified === undefined) ?? naming[0]
	if (entry === undefined) return 'none'
	if (entry.unverified !== undefined) {
		if (entry.unverifiedKind === 'retired') return 'retired'
		return entry.unverifiedKind === 'other-version' ? 'other-version' : 'unbacked'
	}
	return counting.some((receipt) => receipt.kind === 'accepted' && receipt.caseHash === caseHash)
		? 'counts'
		: 'receipt-not-written'
}

/** The note a standing shows on the case's line; undefined for a standing with none. */
export function acceptStandingNoteOf(params: AcceptStandingNoteParams): string | undefined {
	const { standing, testCase } = params
	if (standing !== 'receipt-not-written' && standing !== 'other-version' && standing !== 'retired')
		return undefined
	const label = caseLabel(testCase)
	if (standing === 'retired')
		return fillMessage({ template: ACCEPT_STANDING_NOTES.retired, values: { case: label } })
	if (standing === 'receipt-not-written')
		return fillMessage({
			template: ACCEPT_STANDING_NOTES.receiptNotWritten,
			values: { file: testCase.file },
		})
	const personRoute = fillMessage({
		template: ACCEPT_PERSON_ROUTE,
		values: { case: shellWord(label), lot: params.lot ?? UNNAMED_LOT },
	})
	return params.reader === 'hook'
		? fillMessage({
				template: ACCEPT_STANDING_NOTES.otherVersion,
				values: {
					laneRoute: fillMessage({
						template: ACCEPT_LANE_ROUTE,
						values: { case: shellWord(label) },
					}),
					personRoute,
				},
			})
		: fillMessage({
				template: ACCEPT_STANDING_NOTES.otherVersionRed,
				values: { file: testCase.file, personRoute },
			})
}

/**
 * The line a case-hash reader (status, red, green, the gate) shows of the lot file's accept entry naming the case:
 * the standing's note, or the unverified line as before for an entry the store does not back; undefined when none.
 */
export function acceptNoteOf(params: {
	acceptances: readonly DeclaredCaseEntry[]
	testCase: TestCaseId
	caseHash: string
	/** The receipts of the case that count (`countingReceipts`). */
	counting: readonly TddReceipt[]
	/** The case's own red then green proves it (or a reader already judged it so). */
	proven?: boolean
	/** The lot the run belongs to; undefined when unknown. */
	lot: string | undefined
}): string | undefined {
	const { acceptances, testCase, counting } = params
	const standing = acceptStandingOf({
		testCase,
		caseHash: params.caseHash,
		declared: acceptances,
		counting,
		proven:
			params.proven === true ||
			isProvenRedThenGreen({ receipts: counting, caseHash: params.caseHash }),
	})
	return standing === 'unbacked'
		? unverifiedNoteOf({ entries: acceptances, testCase, list: 'accept' })
		: acceptStandingNoteOf({ standing, testCase, lot: params.lot })
}
