import type { CommandRule, CommandRuleId, Operand } from './command-rule.types.ts'
import type { RunnableStation } from './station-run.types.ts'

/** The only fields a command request may carry: any other one may change what runs. */
export const COMMAND_RAW_INPUT_KEYS: readonly string[] = ['command', 'description']

export const COMMAND_LENGTH_LIMIT = 400

/** A word the shell takes as it is spelled, save a leading `=`, which is refused beside it. */
export const COMMAND_PLAIN_WORD = /^[A-Za-z0-9._/@%+=:,-]+$/

/** A revision word: never starts with `-`, `.` or `/`. */
export const COMMAND_REVISION_WORD = /^[A-Za-z0-9_][A-Za-z0-9_./@:-]*$/

export const COMMAND_INT_VALUE = /^[0-9]{1,4}$/

export const COMMAND_ASK_REASONS = [
	'extra-input',
	'not-plain',
	'no-rule',
	'flag-not-listed',
	'operand-outside',
	'operand-shape',
	'operand-count',
] as const

const NONE: Operand = { kind: 'none', max: 0 }
const PATHS: Operand = { kind: 'path', max: 8 }
const REVISIONS: Operand = { kind: 'revision', max: 2 }

/** Every command that may run without a person. None runs code of the worktree or loads a program through it. */
export const COMMAND_RULES: readonly CommandRule[] = [
	{ id: 'pwd', words: ['pwd'], spelling: 'pwd', flags: [], operands: { before: NONE } },
	{
		id: 'ls',
		words: ['ls'],
		spelling: 'ls [<path>]',
		flags: [{ name: '-1' }, { name: '-a' }, { name: '-l' }, { name: '-h' }],
		operands: { before: PATHS },
	},
	{
		id: 'git-status',
		words: ['git', 'status'],
		spelling: 'git status [-- <path>]',
		flags: [{ name: '--short' }, { name: '--branch' }, { name: '--porcelain' }],
		operands: { before: NONE, after: PATHS },
	},
	{
		id: 'git-diff',
		words: ['git', 'diff'],
		spelling: 'git diff [<rev> [<rev>]] [-- <path>]',
		flags: [
			{ name: '--stat' },
			{ name: '--numstat' },
			{ name: '--name-only' },
			{ name: '--name-status' },
			{ name: '--no-color' },
			{ name: '--cached' },
			{ name: '--check' },
			{ name: '--unified', value: 'int' },
			{ name: '--diff-filter', value: ['A', 'C', 'D', 'M', 'R', 'T', 'U', 'X', 'B'] },
		],
		operands: { before: REVISIONS, after: PATHS },
	},
	{
		id: 'git-log',
		words: ['git', 'log'],
		spelling: 'git log [--max-count=<n>] [<rev>] [-- <path>]',
		flags: [
			{ name: '--oneline' },
			{ name: '--stat' },
			{ name: '--name-only' },
			{ name: '--name-status' },
			{ name: '--no-color' },
			{ name: '-p' },
			{ name: '--max-count', value: 'int' },
		],
		operands: { before: REVISIONS, after: PATHS },
	},
	{
		id: 'git-show',
		words: ['git', 'show'],
		spelling: 'git show <rev>',
		flags: [{ name: '--stat' }, { name: '--name-only' }, { name: '--no-color' }],
		operands: { before: REVISIONS },
	},
]

/** For a station that judges: every rule. */
export const INSPECT_RULES: readonly CommandRuleId[] = COMMAND_RULES.map(function idOf(rule) {
	return rule.id
})

/** For a station that edits: no git read over a tree another station wrote. */
export const EDIT_INSPECT_RULES: readonly CommandRuleId[] = ['pwd', 'ls']

export const STATION_COMMAND_RULES: Readonly<Record<RunnableStation, readonly CommandRuleId[]>> = {
	'test-writer': EDIT_INSPECT_RULES,
	'test-reviewer': INSPECT_RULES,
	implementer: EDIT_INSPECT_RULES,
	reviewer: INSPECT_RULES,
	fixer: EDIT_INSPECT_RULES,
	'independent-reviewer': INSPECT_RULES,
}

/** The prompt line that names a station's commands, up to the list. */
export const COMMAND_LIST_OPENING =
	'Commands that run without asking, one plain command per call (no pipes, quotes, redirects, && or ;): '

export const COMMAND_REVISION_NOTE = 'Write a revision as main...HEAD (no ~, ^, @{} or -<n>).'

export const COMMAND_LIST_REST =
	"Any other command waits for a person's answer or is refused: ask only for the commands you need. Read and search files with your file tools, not with a command."

/** The names no write may touch without a person, at any depth: the listed commands load them (folded spelling). */
export const PROTECTED_ANYWHERE_NAMES: readonly string[] = ['.git', 'node_modules']

/** The file name no write may touch without a person, as the last name of a path. */
export const PROTECTED_LAST_NAME = '.npmrc'

/** The code points git's own `.git` guard ignores in a name. */
export const PROTECTED_IGNORED_CODE_POINTS = /[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/gu

/** The links one protected path may pass before it counts as a loop. */
export const PROTECTED_LINK_LIMIT = 40

/** Why a write to a protected path is held. */
export const PROTECTED_PATH_REASON = 'protected-path'
