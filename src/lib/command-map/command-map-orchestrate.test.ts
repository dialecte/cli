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
const TURN_INPUT_USAGE =
	'dialecte orchestrate turn-input --role <word> --rules <file> --arrived <file> [--notes <file>]... [--queue <file>] [--repository <path>]'
const INIT_USAGE = 'dialecte orchestrate init [--workspace <path>] [--repo <path>]... [--json]'
const LANE_USAGE = 'dialecte orchestrate lane <name> --repo <path>... [--workspace <path>] [--json]'
const TAKEOVER_USAGE =
	'dialecte orchestrate takeover --session <id> [--lane <name>] [--workspace <path>] [--json]'
const CURRENT_USAGE = 'dialecte orchestrate current [--lane <name>] [--workspace <path>] [--json]'
const USAGES = [
	USAGE,
	PERSON_LINES_USAGE,
	GATHER_USAGE,
	TURN_INPUT_USAGE,
	INIT_USAGE,
	LANE_USAGE,
	TAKEOVER_USAGE,
	CURRENT_USAGE,
]
const VERBS = [
	'status',
	'person-lines',
	'gather',
	'turn-input',
	'init',
	'lane',
	'takeover',
	'current',
]
const FLAGS = [
	'--workspace',
	'--json',
	'--queue',
	'--repository',
	'--role',
	'--rules',
	'--arrived',
	'--notes',
	'--repo',
	'--session',
	'--lane',
]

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

	it('help -> the person-lines note names the form a line must have', () => {
		const entry = entryNamed('orchestrate') as CommandEntry
		const { commands } = JSON.parse(renderCommandJson({ name: 'orchestrate', entry })) as Omit<
			HelpJson,
			'renamed'
		>
		const note = commands[0]?.notes?.find((candidate) => candidate.startsWith('person-lines - '))

		expect(note).toContain(
			'a line is judged only in the form cd <absolute path> && <this cli> ..., with <this cli> being npx --no-install dialecte in a folder that installs @dialecte/cli, node with the file of the cli that judges, or dialecte, which is trusted by its name; every other form is refused with its reason',
		)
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

	it('help -> the turn-input notes and exit codes: its parts, and that it writes nothing', () => {
		const entry = entryNamed('orchestrate') as CommandEntry
		const { commands } = JSON.parse(renderCommandJson({ name: 'orchestrate', entry })) as Omit<
			HelpJson,
			'renamed'
		>
		const notes = commands[0]?.notes ?? []
		const exitCodes = commands[0]?.exitCodes ?? []
		const starts = ['turn-input - ', '--role - ', '--rules, --arrived, --notes - ']

		expect({
			notes: notes.filter((note) => starts.some((start) => note.startsWith(start))),
			exitCodes: exitCodes.filter((line) => line.includes('turn-input: ')),
		}).toEqual({
			notes: [
				'turn-input - prints one document for one turn of a role: the role, the time, the repository and its head, the open change requests, the ten newest commits of the base branch as last fetched, the open lots, what waits for the person, the load and free disk, then the handed texts, each whole between marks that hold its hash; a damaged queue line exits 0 with a count (person-lines exits 1); it takes --queue and --repository, no --json, and writes nothing',
				'--role - the word the document names the role with; required',
				'--rules, --arrived, --notes - the files handed over word for word (relative to the current folder): what arrived, then the rules, then the notes in the order given; --rules and --arrived are required, --notes is repeatable',
			],
			exitCodes: [
				'1  turn-input: the host or git refused a read (nothing partial is printed)',
				'2  turn-input: --role, --rules or --arrived is missing, a handed file cannot be read, is empty or is not a text file, the queue file is missing or of another shape, or --repository is not a directory',
			],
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
