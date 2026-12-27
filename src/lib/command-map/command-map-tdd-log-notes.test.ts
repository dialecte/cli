import { COMMAND_MAP } from './command-map.constants.ts'

import { describe, expect, it } from 'vitest'

/** The one note of the verb in a command's help. */
function noteOf(params: { command: 'lot' | 'tdd'; verb: string }): string {
	const notes = COMMAND_MAP[params.command].notes ?? []
	return notes.find((note) => note.startsWith(`${params.verb} - `)) ?? 'no note of the verb'
}

describe('the command map notes of accepts and of the kept runs', () => {
	it('the accept note → an accept counts for the version of the case it names', () => {
		expect(noteOf({ command: 'lot', verb: 'accept' })).toContain(
			'an accept counts for the version of the case it names: an edited case needs a new one',
		)
	})

	it.each(['one file per run', 'tdd-runs', 'lot folder', 'no verdict reads it'])(
		'the log note → holds "%s"',
		(said) => {
			expect(noteOf({ command: 'tdd', verb: 'log' })).toContain(said)
		},
	)
})
