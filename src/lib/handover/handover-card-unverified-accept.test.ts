/** The card's text for an accept the lot store does not back: the status note for a retired accept, else the evidence line. */
import { ACCEPT_STANDING_NOTES } from '../tdd/accept-standing.constants.ts'
import { UNVERIFIED_ACCEPT_LINE, UNVERIFIED_WHY } from '../tdd/tdd.constants.ts'
import { unverifiedAcceptLineOf } from './handover-card.ts'

import { describe, expect, it } from 'vitest'

import type { DeclaredCaseEntry } from '../tdd/tdd.types.ts'

const CASE = 'src/a.test.ts::D > one'

describe('unverifiedAcceptLineOf', () => {
	it.each([
		{
			shape: 'an accept that reads retired: revised',
			entry: {
				case: CASE,
				reason: 'proven by hand',
				unverified: UNVERIFIED_WHY.retiredRevised,
				unverifiedKind: 'retired',
			} satisfies DeclaredCaseEntry,
			line: ACCEPT_STANDING_NOTES.retired.replace('{case}', CASE),
		},
		{
			shape: 'an accept with no evidence',
			entry: {
				case: CASE,
				reason: 'proven by hand',
				unverified: UNVERIFIED_WHY.noAcceptLine,
				unverifiedKind: 'no-accept-line',
			} satisfies DeclaredCaseEntry,
			line: `${CASE}  ${UNVERIFIED_ACCEPT_LINE.replace('{why}', UNVERIFIED_WHY.noAcceptLine)}`,
		},
	])('$shape → its card line', ({ entry, line }) => {
		expect(unverifiedAcceptLineOf(entry)).toBe(line)
	})
})
