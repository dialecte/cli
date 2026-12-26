import { COMMANDS } from '../../cli.constants.ts'
import { COMMAND_MAP } from './command-map.constants.ts'
import { commandSurfaceOf } from './command-surface.ts'
import { renderCommandJson, renderCommandSection, renderGlobalHelp } from './render-help.ts'

import { describe, expect, it } from 'vitest'

import type { CommandEntry } from './command-map.types.ts'
import type { HelpJson } from './command-map.types.ts'

const USAGE = 'dialecte orchestrate status [--workspace <path>] [--json]'
const PERSON_LINES_USAGE = 'dialecte orchestrate person-lines --queue <file> [--json]'
const GATHER_USAGE = 'dialecte orchestrate gather [--repository <path>] [--json]'

function entryNamed(name: string): CommandEntry | undefined {
	return Object.entries(COMMAND_MAP).find(([key]) => key === name)?.[1] as CommandEntry | undefined
}

describe('the command map: orchestrate', () => {
	it('command map and help -> Workspace command, exact status usage, verbs and flags', () => {
		const entry = entryNamed('orchestrate')
		const section = entry === undefined ? '' : renderCommandSection({ name: 'orchestrate', entry })
		const commandJson =
			entry === undefined
				? { commands: [] }
				: (JSON.parse(renderCommandJson({ name: 'orchestrate', entry })) as Omit<
						HelpJson,
						'renamed'
					>)
		const command = commandJson.commands.find((candidate) => candidate.name === 'orchestrate')

		expect({
			registered: Object.keys(COMMANDS).includes('orchestrate'),
			entry: {
				family: entry?.family,
				usage: entry?.usage,
			},
			surface:
				entry === undefined
					? { name: 'orchestrate', verbs: [], flags: [] }
					: commandSurfaceOf({ name: 'orchestrate', entry }),
			helpUsage: section
				.split('\n')
				.map((line) => line.trim())
				.filter((line) => line.startsWith('dialecte orchestrate')),
			helpJson: command === undefined ? undefined : { verbs: command.verbs, flags: command.flags },
			global: renderGlobalHelp().includes('orchestrate'),
		}).toEqual({
			registered: true,
			entry: { family: 'Workspace', usage: [USAGE, PERSON_LINES_USAGE, GATHER_USAGE] },
			surface: {
				name: 'orchestrate',
				verbs: ['status', 'person-lines', 'gather'],
				flags: ['--workspace', '--json', '--queue', '--repository'],
			},
			helpUsage: [USAGE, PERSON_LINES_USAGE, GATHER_USAGE],
			helpJson: {
				verbs: ['status', 'person-lines', 'gather'],
				flags: ['--workspace', '--json', '--queue', '--repository'],
			},
			global: true,
		})
	})

	it('help -> the gather notes and exit codes', () => {
		const entry = entryNamed('orchestrate') as CommandEntry
		const { commands } = JSON.parse(renderCommandJson({ name: 'orchestrate', entry })) as Omit<
			HelpJson,
			'renamed'
		>
		const notes = commands[0]?.notes ?? []
		const exitCodes = commands[0]?.exitCodes ?? []
		function noteOf(start: string): string | undefined {
			return notes.find((note) => note.startsWith(start))
		}

		expect({
			gather: noteOf('gather - ') !== undefined,
			repository: noteOf('--repository - ') !== undefined,
			json: noteOf('gather --json - ')?.includes('orchestrate-gather.schema.json (schema 1)'),
			refused: exitCodes.includes(
				'1  gather: the host refused a read (nothing partial is printed)',
			),
			usageExit: exitCodes.some(
				(line) => line.startsWith('2  ') && line.includes('--repository is not a directory'),
			),
		}).toEqual({
			gather: true,
			repository: true,
			json: true,
			refused: true,
			usageExit: true,
		})
	})
})
