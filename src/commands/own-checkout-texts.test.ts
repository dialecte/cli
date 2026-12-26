/** The notes of `ci` and `skills`: each says whose data a linked worktree of the cli is compared with. */
import { CI_DEFINITION } from '../lib/command-map/definitions/ci.constants.ts'
import { SKILLS_DEFINITION } from '../lib/command-map/definitions/skills.constants.ts'

import { describe, expect, it } from 'vitest'

const noteCases = [
	{
		name: 'ci',
		notes: CI_DEFINITION.entry.notes,
		note: "in a linked worktree of the cli's own repository, check and sync compare with and write from that worktree's template",
	},
	{
		name: 'skills',
		notes: SKILLS_DEFINITION.entry.notes,
		note: "in a linked worktree of the cli's own repository, check judges commands and stations by that worktree's doc/commands/surface.json, or by the running cli's own lists when that file is absent or unreadable",
	},
]

describe('the notes on a linked worktree of the cli', () => {
	it.each(noteCases)('$name says whose data it reads', ({ notes, note }) => {
		expect(notes).toContain(note)
	})
})
