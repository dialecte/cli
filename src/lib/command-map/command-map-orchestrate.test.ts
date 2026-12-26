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
const INIT_USAGE = 'dialecte orchestrate init [--workspace <path>] [--repo <path>]... [--json]'
const LANE_USAGE = 'dialecte orchestrate lane <name> --repo <path>... [--workspace <path>] [--json]'
const TAKEOVER_USAGE =
	'dialecte orchestrate takeover --session <id> [--lane <name>] [--workspace <path>] [--json]'
const CURRENT_USAGE = 'dialecte orchestrate current [--lane <name>] [--workspace <path>] [--json]'
const USAGES = [
	USAGE,
	PERSON_LINES_USAGE,
	GATHER_USAGE,
	INIT_USAGE,
	LANE_USAGE,
	TAKEOVER_USAGE,
	CURRENT_USAGE,
]
const VERBS = ['status', 'person-lines', 'gather', 'init', 'lane', 'takeover', 'current']
const FLAGS = ['--workspace', '--json', '--queue', '--repository', '--repo', '--session', '--lane']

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
			entry: { family: 'Workspace', usage: USAGES },
			surface: {
				name: 'orchestrate',
				verbs: VERBS,
				flags: FLAGS,
			},
			helpUsage: USAGES,
			helpJson: {
				verbs: VERBS,
				flags: FLAGS,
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

	it('help -> the init notes and exit codes', () => {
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
			init: noteOf('init - ') !== undefined,
			repo: noteOf('--repo - ') !== undefined,
			json: notes.some((note) => note.includes('orchestrate-lanes.schema.json (schema 1)')),
			refused: exitCodes.some((line) => line.startsWith('1  init: ')),
			usageExit: exitCodes.some((line) => line.startsWith('2  ') && /--repo(?!sitory)/.test(line)),
		}).toEqual({ init: true, repo: true, json: true, refused: true, usageExit: true })
	})

	it('help -> the lane, takeover and current notes and exit codes', () => {
		const entry = entryNamed('orchestrate') as CommandEntry
		const { commands } = JSON.parse(renderCommandJson({ name: 'orchestrate', entry })) as Omit<
			HelpJson,
			'renamed'
		>
		const notes = commands[0]?.notes ?? []
		const exitCodes = commands[0]?.exitCodes ?? []
		const starts = ['lane - ', 'takeover - ', 'current - ', '--session - ', '--lane - ']

		expect({
			notes: starts.filter((start) => notes.some((note) => note.startsWith(start))),
			refused: exitCodes.some((line) => line.startsWith('1  ') && line.includes('takeover')),
			usageExit: exitCodes.some((line) => line.startsWith('2  ') && /--lane\b/.test(line)),
		}).toEqual({ notes: starts, refused: true, usageExit: true })
	})
})
