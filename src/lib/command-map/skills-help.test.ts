/** `dialecte skills`: the `sync` usage line and help note, each whole. */
import { COMMAND_MAP } from './command-map.constants.ts'

import { describe, expect, it } from 'vitest'

describe('the help of skills sync', () => {
	it('the usage line → whole', () => {
		const lines = COMMAND_MAP.skills.usage.filter((line) =>
			line.startsWith('dialecte skills sync '),
		)

		expect(lines).toEqual([
			'dialecte skills sync [--agent claude,copilot,agents] [--copy] [--from <workspace>] [--contributing | --no-contributing] [--vendor <id>] [--agents-file | --no-agents-file]',
		])
	})

	it('the help note → whole', () => {
		const notes = COMMAND_MAP.skills.notes?.filter((note) => note.startsWith('sync - '))

		expect(notes).toEqual([
			'sync - install the consumer skills of your dependencies (or of local checkouts) for your agents; --contributing adds the contributor skills, remembered until --no-contributing; remembers the model vendor; with the contributor skills, a doctor --brief session-start check in AGENTS.md and the station agents; a missing AGENTS.md is created only on a yes or with --agents-file, the section is never removed, and --no-agents-file leaves AGENTS.md alone; an unknown option is refused',
		])
	})
})
