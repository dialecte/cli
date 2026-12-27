import type { CommandAskReason } from './command-rule.types.ts'

/** The line a held permission request prints; each `{name}` is filled, every value escaped. */
export const HELD_LINE =
	'? runner: permission {request} held ({kind}): {what}: answer with dialecte runner answer {session} {request} allow|reject'

/** What the held line says of a request that names a command, after its title. */
export const HELD_COMMAND_PART = ', command: {command}'

/** What the held line says of why the rule held the request, after the command. */
export const HELD_REASON_PART = ' [{reason}]'

/** Each reason a rule holds a request for, in words. */
export const COMMAND_ASK_LINES: Readonly<Record<CommandAskReason | 'protected-path', string>> = {
	'extra-input': 'the request carries more than a command',
	'not-plain': 'not one plain command',
	'no-rule': "not on this station's list",
	'flag-not-listed': 'a flag that is not listed',
	'operand-outside': 'a path outside the worktree',
	'operand-shape': 'an operand that is not a plain revision or names a file',
	'operand-count': 'too many operands',
	'protected-path': "a write to a path the station's commands load",
}

/** The kind a request names none of. */
export const HELD_UNKNOWN_KIND = 'unknown'
