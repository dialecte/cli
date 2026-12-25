import {
	LOAD_FAILURE_PHRASE,
	UNQUALIFIED_LOAD_PATTERN,
} from '../../../test/bcr-cannot-run-notes.constants.ts'
import { COMMAND_MAP } from './command-map.constants.ts'

import { describe, expect, it } from 'vitest'

describe('the command map notes of a load failure the base cannot judge', () => {
	const NOTES = [...(COMMAND_MAP.tdd.notes ?? []), ...(COMMAND_MAP.lot.notes ?? [])]

	it('no note says the base cannot load the test file without the module the lot adds', () => {
		expect(NOTES.filter((note) => UNQUALIFIED_LOAD_PATTERN.test(note))).toEqual([])
	})

	it('the red note and the revised note both name the module the lot adds', () => {
		expect(
			['red', 'revised'].map(
				(verb) =>
					NOTES.filter(
						(note) => note.startsWith(`${verb} - `) && note.includes(LOAD_FAILURE_PHRASE),
					).length,
			),
		).toEqual([1, 1])
	})
})
