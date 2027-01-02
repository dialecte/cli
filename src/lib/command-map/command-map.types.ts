import type { COMMAND_DEFINITIONS } from './command-map.constants.ts'
import type { RENAMED_FORMS } from './renamed.constants.ts'

/** The families the help groups the commands in, in the order it prints them. */
export type CommandFamily =
	| 'Discover'
	| 'Use'
	| 'Grow'
	| 'Plan'
	| 'Check'
	| 'Hand over'
	| 'Workspace'
	| 'Maintain'

/** What the help says of one command. */
export type CommandEntry = {
	family: CommandFamily
	summary: string
	/** One line per verb and flag shape. */
	usage: string[]
	/** The exit codes that differ from the default (0 answer or green, 1 nothing found or a failed check, 2 usage or refused), one line each. */
	exitCodes: string[]
	example: string
	/** What the usage lines do, one short line each, printed under them. */
	notes?: string[]
}

/** A command's help definition: its name, written once, and its help entry. */
export type CommandDefinition<Name extends string = string> = { name: Name; entry: CommandEntry }

/** The commands that answer only that they were renamed: no family, no help line. */
export type RenamedCommandName = 'record' | 'review' | 'recap'

/** The commands the help lists: the names their definitions declare. */
export type ListedCommandName = (typeof COMMAND_DEFINITIONS)[number]['name']

/** What the map holds for a renamed command: the form that replaced it. */
export type RenamedEntry = { renamedTo: string }

/** The map: one entry per listed command, from its definition, then the renamed ones carrying only `renamedTo`. */
export type CommandMap = Record<ListedCommandName, CommandEntry> &
	Record<RenamedCommandName, RenamedEntry>

/** What the map says a command accepts, derived from its usage lines. */
export type CommandSurface = {
	name: string
	/** The bare words after the command name (`lot` -> finding, decide...), in first-seen order. */
	verbs: string[]
	/** Every `--name` of its usage lines (the zero-config flags expanded), unique, in first-seen order. */
	flags: string[]
}

/** One old form of a renamed command with its new one, words after `dialecte`. */
export type RenamedWords = { old: string; new: string }

/** One command of `dialecte --help --json`: its entry, its name and what it accepts. */
export type HelpJsonCommand = CommandEntry & { name: string; verbs: string[]; flags: string[] }

/** What `dialecte --help --json` prints. */
export type HelpJson = {
	commands: HelpJsonCommand[]
	renamed: RenamedWords[]
}

/** One old form of a renamed command: its words, and the `lot` verb that replaced it. */
export type RenamedForm = {
	command: RenamedCommandName
	/** The old verb, or undefined when the command had none. */
	verb?: string
	/** The verb of `lot` that replaced it. */
	lotVerb: string
}

/** One row of the declared table of the renamed forms, with its literal words. */
export type DeclaredRenamedForm = (typeof RENAMED_FORMS)[number]

/** The review rounds' verbs of `lot`, from the table of the renamed forms. */
export type ReviewRoundVerb = DeclaredRenamedForm['lotVerb']

/** The review rounds' verbs `runRecord` runs. */
export type RecordVerb = Extract<DeclaredRenamedForm, { command: 'record' }>['lotVerb']

/** What `dialecte <renamed command> --help --json` prints: each old form with its new one, words after `dialecte`. */
export type RenamedJson = { renamed: RenamedWords[] }

/**
 * The options a verb's usage lines name: those taking a value and the bare flags, without their dashes, and whether
 * a line writes `--`, the end of the options.
 */
export type VerbOptions = {
	valueOptions: string[]
	flags: string[]
	endsOptions: boolean
}

/** One `--name` of a usage line, without its dashes, and whether a value follows it. */
export type UsageOption = {
	name: string
	takesValue: boolean
}

/** A command line to check against the options its command's usage lines name. */
export type OptionCheckParams = {
	name: ListedCommandName
	/** The words after the command's name, its verb first when it has one. */
	argv: readonly string[]
	/** The verb the lines without one stand for too (`handover <lots.json>` is `handover write`). */
	defaultVerb?: string
	/** Per verb, options no usage line names that the verb still accepts. */
	hidden?: Readonly<Record<string, readonly string[]>>
}
