/** The lot help names the `runner` field of a station event, who writes it, and the fixture tests use (RVE-1 H1). */
import { COMMAND_MAP } from './command-map.constants.ts'

import { describe, expect, it } from 'vitest'

/** The `station - ` note of the lot section, every run of white space as one space; empty when the map holds none. */
function stationNote(): string {
	const note = (COMMAND_MAP.lot.notes ?? []).find((line) => line.startsWith('station - '))
	return (note ?? '').replace(/\s+/g, ' ')
}

const HELP_TEXT = stationNote()

describe('the lot help: the station runner field', () => {
	it.each([
		{ what: 'names the runner field', pattern: /runner\s+field/ },
		{
			what: 'says the runner writes it, in process',
			pattern: /written\s+by\s+the\s+runner,\s+in\s+process/,
		},
		{ what: 'names the fixture judging tests use', pattern: /attestedStation/ },
	])('H1: the station entry $what', ({ pattern }) => {
		expect(HELP_TEXT).toMatch(pattern)
	})
})
