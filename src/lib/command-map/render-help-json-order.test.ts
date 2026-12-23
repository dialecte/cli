/** `--help --json` prints a command's keys in the declared order, whatever order its definition is written in. */
import { jsonOf } from '../print/print.ts'
import { commandSurfaceOf } from './command-surface.ts'
import { renderCommandJson } from './render-help.ts'

import { describe, expect, it } from 'vitest'

import type { CommandDefinition } from './command-map.types.ts'

/** A definition whose entry is written in reverse key order, `notes` included or not. */
function reversedDefinitionOf(params: { notes: boolean }): CommandDefinition {
	return {
		name: 'demo',
		entry: {
			example: 'dialecte demo run',
			exitCodes: ['3 the demo failed'],
			...(params.notes && { notes: ['run - runs the demo'] }),
			usage: ['dialecte demo run [--json]'],
			summary: 'A demo command',
			family: 'Use',
		},
	}
}

describe('the help JSON key order', () => {
	it.each([
		['J1 a definition written in reverse key order, with notes', true],
		['J2 a definition written in reverse key order, without notes', false],
	])(
		'%s → the declared order: name, family, summary, usage, notes, exit codes, example, verbs, flags',
		(_title, notes) => {
			const definition = reversedDefinitionOf({ notes })
			const { verbs, flags } = commandSurfaceOf(definition)
			const { entry } = definition
			const declared = {
				name: definition.name,
				family: entry.family,
				summary: entry.summary,
				usage: entry.usage,
				notes: entry.notes,
				exitCodes: entry.exitCodes,
				example: entry.example,
				verbs,
				flags,
			}
			expect(renderCommandJson(definition)).toBe(jsonOf({ commands: [declared] }, 2))
		},
	)
})
