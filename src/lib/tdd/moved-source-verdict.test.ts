/** `sourceVerdictOf`: one source of a moved case is carried, skipped or refused by the one table of D5 Q3, a row each. */
import { sourceVerdictOf } from './moved-source-verdict.ts'

import { describe, expect, it } from 'vitest'

describe('sourceVerdictOf', () => {
	it('red, same call, checks keep it → carry', () => {
		expect(
			sourceVerdictOf({
				red: true,
				sameCall: true,
				kept: true,
				caseEntry: true,
				targetRevised: false,
				targetAccepted: false,
			}),
		).toBe('carry')
	})

	it('red, same call, a dependency or the own code differs, the target revised → refuse (the checks are never bypassed)', () => {
		expect(
			sourceVerdictOf({
				red: true,
				sameCall: true,
				kept: false,
				caseEntry: true,
				targetRevised: true,
				targetAccepted: false,
			}),
		).toBe('refuse')
	})

	it('red, another call, the target revised or holding its own accept → skip', () => {
		expect(
			sourceVerdictOf({
				red: true,
				sameCall: false,
				kept: false,
				caseEntry: true,
				targetRevised: false,
				targetAccepted: true,
			}),
		).toBe('skip')
	})

	it('red, another call, the target neither revised nor accepted → refuse', () => {
		expect(
			sourceVerdictOf({
				red: true,
				sameCall: false,
				kept: false,
				caseEntry: true,
				targetRevised: false,
				targetAccepted: false,
			}),
		).toBe('refuse')
	})

	it('no red, a file entry → skip (neither carried nor refused)', () => {
		expect(
			sourceVerdictOf({
				red: false,
				sameCall: false,
				kept: false,
				caseEntry: false,
				targetRevised: false,
				targetAccepted: false,
			}),
		).toBe('skip')
	})

	it('no red, a case entry, the target revised or holding its own accept → skip', () => {
		expect(
			sourceVerdictOf({
				red: false,
				sameCall: false,
				kept: false,
				caseEntry: true,
				targetRevised: true,
				targetAccepted: false,
			}),
		).toBe('skip')
	})

	it('no red, a case entry, the target neither revised nor accepted → refuse (no red receipt)', () => {
		expect(
			sourceVerdictOf({
				red: false,
				sameCall: false,
				kept: false,
				caseEntry: true,
				targetRevised: false,
				targetAccepted: false,
			}),
		).toBe('refuse')
	})
})
