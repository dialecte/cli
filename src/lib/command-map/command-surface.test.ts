import { COMMAND_MAP } from './command-map.constants.ts'
import { commandSurfaceOf } from './command-surface.ts'
import { answerRenamed } from './renamed-answer.ts'
import { RENAMED_FORMS, RENAMED_LINE } from './renamed.constants.ts'
import { renderCommandJson, renderHelpJson } from './render-help.ts'

import { describe, expect, it } from 'vitest'

import type { CommandEntry, HelpJson } from './command-map.types.ts'

const ZERO_CONFIG_FLAGS = [
	'--namespace',
	'--entry',
	'--constants-dir',
	'--out',
	'--version',
	'--tsconfig',
	'--format-config',
	'--no-format',
]

/** The verbs of the lot command as the map's own usage lines give them, in the map order. */
function mapLotVerbs(): string[] {
	return commandSurfaceOf({ name: 'lot', entry: COMMAND_MAP.lot }).verbs
}

/** An entry holding only the usage lines the derivation reads. */
function entryOf(usage: string[]): CommandEntry {
	return { family: 'Check', summary: 'x', usage, exitCodes: [], example: 'x' }
}

/** What `dialecte --help --json` prints, parsed. */
function helpJson(): HelpJson {
	return JSON.parse(renderHelpJson())
}

/** The one command of `--help --json` by name. */
function commandOf(name: string): HelpJson['commands'][number] | undefined {
	return helpJson().commands.find((command) => command.name === name)
}

describe('commandSurfaceOf', () => {
	const testCases: Record<string, { usage: string[]; verbs: string[]; flags: string[] }> = {
		'bare words after the command → verbs, in first-seen order, one per usage line': {
			usage: [
				'dialecte demo red [--json]',
				'dialecte demo green',
				'dialecte demo status | demo status --legend',
			],
			verbs: ['red', 'green', 'status'],
			flags: ['--json', '--legend'],
		},
		'the same verb on two lines → listed once': {
			usage: ['dialecte demo run <a>', 'dialecte demo run <b> --keep'],
			verbs: ['run'],
			flags: ['--keep'],
		},
		'a placeholder, an option group, a group, a quote or a flag in the verb place → no verb': {
			usage: [
				'dialecte demo <file>',
				'dialecte demo [<name>]',
				'dialecte demo (a | b)',
				'dialecte demo "x"',
				'dialecte demo --legend',
			],
			verbs: [],
			flags: ['--legend'],
		},
		'a word that is no bare lowercase word (a file name, an upper-case word) → no verb': {
			usage: ['dialecte demo lots.json', 'dialecte demo Tag'],
			verbs: [],
			flags: [],
		},
		'flags anywhere in a usage line, in groups and after values → unique, first-seen order': {
			usage: [
				'dialecte demo [--fast | --full] [--base <ref>] [--declare <path>]... [--json]',
				'dialecte demo --hook [--no-reuse] [--fast]',
			],
			verbs: [],
			flags: ['--fast', '--full', '--base', '--declare', '--json', '--hook', '--no-reuse'],
		},
		'a flag shape with a value list → the flag name only': {
			usage: ['dialecte demo [--mode changed|audit] [--severity <a|b>]'],
			verbs: [],
			flags: ['--mode', '--severity'],
		},
		'[zero-config flags] → expanded to the zero-config flags, after the flags written before it': {
			usage: ['dialecte demo [--check] [zero-config flags]'],
			verbs: [],
			flags: ['--check', ...ZERO_CONFIG_FLAGS],
		},
		'[zero-config flags] and some of them written too → each flag once': {
			usage: ['dialecte demo [zero-config flags] [--format-config <path> | --no-format]'],
			verbs: [],
			flags: ZERO_CONFIG_FLAGS,
		},
	}

	for (const [title, testCase] of Object.entries(testCases)) {
		it(title, () => {
			expect(commandSurfaceOf({ name: 'demo', entry: entryOf(testCase.usage) })).toEqual({
				name: 'demo',
				verbs: testCase.verbs,
				flags: testCase.flags,
			})
		})
	}
})

describe('dialecte --help --json, verbs and flags of the real map', () => {
	it('lot → the verbs of --help --json are the verbs of the map usage lines, in the map order', () => {
		expect(commandOf('lot')?.verbs).toEqual(mapLotVerbs())
	})

	it('lot → every verb of the map has a usage line and a note line, and the command has one example (the map holds no example per verb)', () => {
		const verbs = mapLotVerbs()
		const { usage, notes = [], example } = COMMAND_MAP.lot

		expect({
			withoutUsage: verbs.filter(
				(verb) => !usage.some((line) => line.startsWith(`dialecte lot ${verb} `)),
			),
			withoutNote: verbs.filter(
				(verb) => !notes.some((note) => note.split(' - ')[0].split('|').includes(verb)),
			),
			example: example.trim() === '',
		}).toEqual({ withoutUsage: [], withoutNote: [], example: false })
		expect(verbs).not.toEqual([])
	})

	it('the renamed old forms still answer renamed, naming the lot verb that replaced each', () => {
		expect(
			RENAMED_FORMS.map(
				(form) =>
					answerRenamed({ command: form.command, argv: 'verb' in form ? [form.verb] : [] }).split(
						'\n',
					)[0],
			),
		).toEqual(
			RENAMED_FORMS.map((form) =>
				RENAMED_LINE.replace(
					'{old}',
					'verb' in form ? `${form.command} ${form.verb}` : form.command,
				).replace('{new}', `lot ${form.lotVerb}`),
			),
		)
	})

	it('api → find, show', () => {
		expect(commandOf('api')?.verbs).toEqual(['find', 'show'])
	})

	it('tdd → red, green, status, log', () => {
		expect(commandOf('tdd')?.verbs).toEqual(['red', 'green', 'status', 'log'])
	})

	it('handover → write, show, review, run, abandon, list', () => {
		// review (P3.4) joins the verbs; where it stands in the usage lines is the map's to say
		expect([...(commandOf('handover')?.verbs ?? [])].sort()).toEqual(
			['write', 'show', 'review', 'run', 'abandon', 'list'].sort(),
		)
	})

	it('gate → no verb, every flag of its usage lines, the global --help and -h left out', () => {
		expect(commandOf('gate')).toMatchObject({
			verbs: [],
			flags: expect.arrayContaining([
				'--fast',
				'--full',
				'--base',
				'--no-reuse',
				'--declare',
				'--json',
				'--hook',
			]),
		})
		expect(commandOf('gate')?.flags).not.toContain('--help')
		expect(commandOf('gate')?.flags).not.toContain('-h')
	})

	it('bench → --check and the zero-config flags', () => {
		expect(commandOf('bench')?.flags).toEqual(
			expect.arrayContaining(['--check', ...ZERO_CONFIG_FLAGS]),
		)
	})

	it('every listed command → carries the surface the derivation gives its map entry', () => {
		const listed = Object.entries(COMMAND_MAP).filter(
			(pair): pair is [string, CommandEntry] => 'family' in pair[1],
		)

		expect(listed.map(([name, entry]) => commandSurfaceOf({ name, entry }))).toEqual(
			helpJson().commands.map((command) => ({
				name: command.name,
				verbs: command.verbs,
				flags: command.flags,
			})),
		)
	})
})

/** The lot notes whose head is `head` (`<head> - ...`). */
function lotNotesOf(head: string): string[] {
	return (COMMAND_MAP.lot.notes ?? []).filter((note) => note.startsWith(`${head} - `))
}

describe('lot voided in the command map', () => {
	it('is a verb of lot, with its one usage line and one note of its own', () => {
		const { usage } = COMMAND_MAP.lot

		expect({
			verb: mapLotVerbs().includes('voided'),
			usage: usage.filter((line) => line.startsWith('dialecte lot voided ')),
			notes: lotNotesOf('voided').length,
		}).toEqual({
			verb: true,
			usage: ['dialecte lot voided <case> <reason> --by <who> --lot <lot>'],
			notes: 1,
		})
	})

	it('the note of a person’s gone names lot voided for a case still in its file', () => {
		expect(lotNotesOf('gone <case> --by').map((note) => note.includes('lot voided'))).toEqual([
			true,
		])
	})

	it('the note of start --from names the retirements copy and its hash in the carry.json record', () => {
		const notes = (COMMAND_MAP.lot.notes ?? []).filter((note) => note.startsWith('start - --from '))

		// the declaration of the record: `carry.json ({ schema, ..., retirements })`
		expect(
			notes.map((note) => [
				note.includes('retirements.jsonl'),
				/carry\.json \(\{[^}]*\bretirements\b/.test(note),
			]),
		).toEqual([[true, true]])
	})
})

describe('a retired red in the command map of tdd', () => {
	it('the carried note says a retired red is not carried', () => {
		const notes = (COMMAND_MAP.tdd.notes ?? []).filter((note) => note.startsWith('carried - '))

		expect(notes.map((note) => /\bretired\b/.test(note))).toEqual([true])
	})
})

describe('dialecte --help --json, renamed', () => {
	it('every old form with its new one, the words after dialecte, in the table order', () => {
		expect(helpJson().renamed).toEqual([
			{ old: 'record review', new: 'lot finding' },
			{ old: 'record decision', new: 'lot decide' },
			{ old: 'record snapshot', new: 'lot snapshot' },
			{ old: 'record choice', new: 'lot choice' },
			{ old: 'record standard', new: 'lot standard' },
			{ old: 'review delta', new: 'lot delta' },
			{ old: 'recap', new: 'lot recap' },
		])
	})
})

describe('dialecte <command> --help --json', () => {
	it('gate → its one command carries no verb and every flag of its usage lines', () => {
		expect(
			JSON.parse(renderCommandJson({ name: 'gate', entry: COMMAND_MAP.gate })).commands,
		).toMatchObject([
			{
				name: 'gate',
				verbs: [],
				flags: [
					'--fast',
					'--full',
					'--base',
					'--no-reuse',
					'--declare',
					'--json',
					'--hook',
					'--commit-msg',
					'--release',
				],
			},
		])
	})

	it('lot → its one command carries the verbs of the map usage lines', () => {
		expect(
			JSON.parse(renderCommandJson({ name: 'lot', entry: COMMAND_MAP.lot })).commands[0].verbs,
		).toEqual(mapLotVerbs())
	})
})
