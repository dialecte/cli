/**
 * The notes of `tdd red` and `lot revised` that tell a case the lot base cannot run, because the base cannot load its
 * test file or its production lacks a name the lot adds and the test reads (D6): the base cannot judge it,
 * an exact entry records it revised.
 */
import {
	REVISED_NOTE_CANNOT_RUN_PARTS,
	RED_NOTE_CANNOT_RUN_PARTS,
} from '../../../test/bcr-cannot-run-notes.constants.ts'
import { COMMAND_MAP } from './command-map.constants.ts'

import { describe, expect, it } from 'vitest'

/** The notes of a command whose first word is `verb` followed by ` - `. */
function notesOfVerb(params: { notes: string[] | undefined; verb: string }): string[] {
	return (params.notes ?? []).filter((note) => note.startsWith(`${params.verb} - `))
}

/** The notes of `notes` that hold every part of `parts`: one note says the whole clause. */
function notesHoldingAll(params: { notes: string[]; parts: string[] }): string[] {
	return params.notes.filter((note) => params.parts.every((part) => note.includes(part)))
}

describe('the command map notes of a case the base cannot run', () => {
	it('tdd red tells a base lacking a name the lot adds cannot judge the case and an exact entry records it revised', () => {
		expect(
			notesHoldingAll({
				notes: notesOfVerb({ notes: COMMAND_MAP.tdd.notes, verb: 'red' }),
				parts: RED_NOTE_CANNOT_RUN_PARTS,
			}),
		).not.toEqual([])
	})

	it('lot revised tells an exact entry records a case the base cannot run for a name the lot adds', () => {
		expect(
			notesHoldingAll({
				notes: notesOfVerb({ notes: COMMAND_MAP.lot.notes, verb: 'revised' }),
				parts: REVISED_NOTE_CANNOT_RUN_PARTS,
			}),
		).not.toEqual([])
	})
})
