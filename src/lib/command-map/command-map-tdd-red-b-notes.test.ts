/**
 * The notes of `tdd red`, `tdd green` and `lot revised` that tell the covered-case route (design RDB-1a step 4, row
 * C10): the red note names the case a covering revision sends to the lot base, the green note names the refusal of
 * an outdated red, the revised note says the base judges the case.
 */
import {
	GREEN_NOTE_PARTS,
	RED_NOTE_COVERED_PART,
	REVISED_NOTE_PARTS,
} from '../../../test/red-b-cycle.constants.ts'
import { COMMAND_MAP } from './command-map.constants.ts'

import { describe, expect, it } from 'vitest'

/** The notes of a command whose first word is `verb` followed by ` - `. */
function notesOfVerb(params: { notes: string[] | undefined; verb: string }): string[] {
	return (params.notes ?? []).filter((note) => note.startsWith(`${params.verb} - `))
}

/** The parts of `parts` that no note of `notes` holds. */
function missingParts(params: { notes: string[]; parts: string[] }): string[] {
	return params.parts.filter((part) => !params.notes.some((note) => note.includes(part)))
}

describe('the command map notes of the covered-case route', () => {
	it('tdd red tells the covered case, its entry, the single base run and the refusal naming the changed files', () => {
		expect(
			missingParts({
				notes: notesOfVerb({ notes: COMMAND_MAP.tdd.notes, verb: 'red' }),
				parts: [RED_NOTE_COVERED_PART],
			}),
		).toEqual([])
	})

	it('tdd green tells the refusal of an outdated red', () => {
		expect(
			missingParts({
				notes: notesOfVerb({ notes: COMMAND_MAP.tdd.notes, verb: 'green' }),
				parts: GREEN_NOTE_PARTS,
			}),
		).toEqual([])
	})

	it('lot revised tells tdd red judges the covered case on the lot base', () => {
		expect(
			missingParts({
				notes: notesOfVerb({ notes: COMMAND_MAP.lot.notes, verb: 'revised' }),
				parts: REVISED_NOTE_PARTS,
			}),
		).toEqual([])
	})
})
