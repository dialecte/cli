/** The texts `lot gone` and `lot voided` print, pinned word for word. */
import { RETIRE_LINES } from './lot-retire.constants.ts'

import { describe, expect, it } from 'vitest'

/** The texts of `voided`, by key. */
const VOIDED_TEXTS: Array<{ key: string; text: string }> = [
	{
		key: 'retired',
		text: 'lot: voided the red of {case} (red {redAt}, by {by}): never counted, not carried; run tdd red next: it proves the case again, or finds that it passes on the lot base, and lot accept can then record it; or a person accepts it (lot accept --by)',
	},
	{
		key: 'noSignature',
		text: "lot voided {case} {reason}: voiding a red is a person's signature; a person runs, from the main checkout {main}: lot voided {case} {reason} --by <person> --lot {lot}",
	},
	{
		key: 'notListed',
		text: 'lot voided: {case} is no longer a case of its test file, or its file left the change: a person retires its red with lot gone',
	},
	{
		key: 'noRed',
		text: 'lot voided: {case} holds no red receipt in lot {lot}: nothing to void; a red carried from another lot is recorded by the first tdd red here: void it after that run',
	},
	{
		key: 'noRedProjects',
		text: 'lot voided: {case} holds no red receipt in lot {lot}: nothing to void; the label is run by the projects {projects}: name the case with its [project]',
	},
	{ key: 'already', text: 'lot voided: the red of {case} (at {redAt}) is already void' },
	{ key: 'listingFailure', text: 'lot voided: {failure}' },
]

/** The text the table holds for a key under `voided`. */
function voidedTextOf(key: string): unknown {
	const lines: Partial<Record<string, unknown>> = RETIRE_LINES
	const voided = (lines.voided ?? {}) as Partial<Record<string, string>>
	return voided[key]
}

describe('RETIRE_LINES', () => {
	it.each(VOIDED_TEXTS)('voided.$key -> its whole wording', ({ key, text }) => {
		expect(voidedTextOf(key)).toBe(text)
	})

	it('T-1: stillListed says a red is retired only when its case left the file or the change', () => {
		expect(RETIRE_LINES.stillListed).toBe(
			'lot gone: {case} is still in its test file: put it right (restore its test form, or lot revised and tdd red); a red is retired only when its case left the file or the change; when its red no longer stands for the case, a person voids it with lot voided',
		)
	})
})
