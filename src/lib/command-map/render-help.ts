import { jsonOf, textOf } from '../print/print.ts'
/** The help the cli prints, rendered from the command definitions. */
import {
	COMMAND_DEFINITIONS,
	COMMAND_FAMILIES,
	COMMAND_MAP,
	FAMILY_COLUMN_WIDTH,
	FAMILY_COMMAND_SEPARATOR,
	GLOBAL_HELP_FOOTER,
	GLOBAL_HELP_NOTES,
	GLOBAL_HELP_TITLE,
	NOTE_VERB_PATTERN,
	NOTE_WIDTH,
	SECTION_HEADINGS,
	SECTION_INDENT,
	USAGE_PREFIX,
} from './command-map.constants.ts'
import { commandSurfaceOf } from './command-surface.ts'
import { allRenamedWords } from './renamed-answer.ts'

import type { PrintedText } from '../print/print.types.ts'
import type {
	CommandDefinition,
	CommandEntry,
	HelpJson,
	HelpJsonCommand,
} from './command-map.types.ts'

/** The global help: the title, one line per family, the footer lines and the notes of every command. */
export function renderGlobalHelp(): PrintedText {
	const listed = listedCommands()
	const familyLines = COMMAND_FAMILIES.map((family) =>
		[
			family.padEnd(FAMILY_COLUMN_WIDTH),
			listed
				.filter((command) => command.entry.family === family)
				.map((command) => command.name)
				.join(FAMILY_COMMAND_SEPARATOR),
		].join(''),
	)
	return textOf([
		GLOBAL_HELP_TITLE,
		'',
		...familyLines,
		'',
		...GLOBAL_HELP_FOOTER,
		'',
		...GLOBAL_HELP_NOTES,
	])
}

/** One command's section: summary, usage lines, exit codes when they differ, example. */
export function renderCommandSection(params: CommandDefinition): PrintedText {
	const { name, entry } = params
	const notes = entry.notes ?? []
	return textOf([
		`${name} - ${entry.summary}`,
		'',
		...entry.usage.map((line) => `${SECTION_INDENT}${line}`),
		...(notes.length ? ['', ...notes.flatMap((note) => wrapNote(note))] : []),
		'',
		...(entry.exitCodes.length
			? [SECTION_HEADINGS.exitCodes, ...entry.exitCodes.map((line) => `${SECTION_INDENT}${line}`)]
			: []),
		`${SECTION_HEADINGS.example} ${entry.example}`,
	])
}

/** `dialecte --help --json`: every command with its entry, verbs and flags, then every renamed form. */
export function renderHelpJson(): PrintedText {
	const json: HelpJson = {
		commands: listedCommands().map((command) => helpJsonCommandOf(command)),
		renamed: allRenamedWords(),
	}
	return jsonOf(json, 2)
}

/** One command's entry as `dialecte <command> --help --json` prints it: the shape of `--help --json`. */
export function renderCommandJson(params: CommandDefinition): PrintedText {
	const json: Omit<HelpJson, 'renamed'> = { commands: [helpJsonCommandOf(params)] }
	return jsonOf(json, 2)
}

/**
 * A command as `--help --json` prints it: its name, its entry, the verbs and flags derived from its usage, in the
 * declared key order whatever order its definition is written in; every key required, so a new entry key is placed
 * here before it type-checks.
 */
function helpJsonCommandOf(params: CommandDefinition): HelpJsonCommand {
	const { name, entry } = params
	const { verbs, flags } = commandSurfaceOf(params)
	const declared: { [Key in keyof Required<HelpJsonCommand>]: HelpJsonCommand[Key] } = {
		name,
		family: entry.family,
		summary: entry.summary,
		usage: entry.usage,
		notes: entry.notes,
		exitCodes: entry.exitCodes,
		example: entry.example,
		verbs,
		flags,
	}
	return declared
}

/** What `lot` answers to no verb or an unknown one: every usage line of the map's lot section, after `lot: `. */
export function renderLotUsage(): PrintedText {
	return textOf([lotUsageLine()])
}

/** The one line of every usage line of the map's lot section, after `lot: `. */
export function lotUsageLine(): string {
	const lotPrefix = `${USAGE_PREFIX}lot `
	return `lot: ${COMMAND_MAP.lot.usage.map((line) => line.replace(lotPrefix, '')).join(' | ')}`
}

/**
 * A note as the section prints it: indented, wrapped within the note width, each continuation line hanging
 * under the text after its `<verb> - ` (under the note's first word when it has none).
 */
function wrapNote(note: string): string[] {
	const hanging =
		SECTION_INDENT + ' '.repeat(note.match(NOTE_VERB_PATTERN)?.[0].length ?? SECTION_INDENT.length)
	const lines: string[] = []
	let line = SECTION_INDENT
	for (const word of note.split(' ')) {
		const empty = line === SECTION_INDENT || line === hanging
		if (!empty && line.length + 1 + word.length > NOTE_WIDTH) {
			lines.push(line)
			line = hanging
		}
		line = line === SECTION_INDENT || line === hanging ? `${line}${word}` : `${line} ${word}`
	}
	lines.push(line)
	return lines
}

/** The entry of a listed command, or undefined for a renamed or unknown name. */
export function listedEntryOf(name: string): CommandEntry | undefined {
	return listedCommands().find((command) => command.name === name)?.entry
}

/** The commands the help lists, in help order: the registry as it is. */
export function listedCommands(): readonly CommandDefinition[] {
	return COMMAND_DEFINITIONS
}
