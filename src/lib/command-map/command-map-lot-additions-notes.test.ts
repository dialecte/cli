/**
 * The notes of `tdd red` and `lot revised` say what a name the lot adds is: an export or a key of an exported object,
 * also in a file whose change is not additive; `tdd red` says what a refused assertion takes. Each new clause stands in
 * the note holding the clauses of a case the base cannot run.
 */
import {
	RED_NOTE_CANNOT_RUN_PARTS,
	REVISED_NOTE_CANNOT_RUN_PARTS,
} from '../../../test/bcr-cannot-run-notes.constants.ts'
import {
	NAME_PHRASE,
	REFUSED_ASSERTION_PARTS,
} from '../../../test/lot-additions-notes.constants.ts'
import { COMMAND_MAP } from './command-map.constants.ts'

import { describe, expect, it } from 'vitest'

/** The notes of a command whose first word is `verb` followed by ` - ` that hold every part of `parts`. */
function notesHoldingAll(params: {
	notes: string[] | undefined
	verb: string
	parts: string[]
}): string[] {
	const { notes = [], verb, parts } = params
	return notes.filter(
		(note) => note.startsWith(`${verb} - `) && parts.every((part) => note.includes(part)),
	)
}

describe('the command map notes of what a lot adds', () => {
	it('N1 tdd red says a key is a name, a declined file too, and what a refused assertion takes', () => {
		expect(
			notesHoldingAll({
				notes: COMMAND_MAP.tdd.notes,
				verb: 'red',
				parts: [...RED_NOTE_CANNOT_RUN_PARTS, NAME_PHRASE, ...REFUSED_ASSERTION_PARTS],
			}),
		).not.toEqual([])
	})

	it('N2 lot revised says a key is a name, a declined file too', () => {
		expect(
			notesHoldingAll({
				notes: COMMAND_MAP.lot.notes,
				verb: 'revised',
				parts: [...REVISED_NOTE_CANNOT_RUN_PARTS, NAME_PHRASE],
			}),
		).not.toEqual([])
	})
})
