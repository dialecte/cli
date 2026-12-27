import type { COMMAND_ASK_REASONS } from './command-rules.constants.ts'
import type { RunnableStation } from './station-run.types.ts'

export type CommandRuleId = 'pwd' | 'ls' | 'git-status' | 'git-diff' | 'git-log' | 'git-show'

/** What a rule takes as operands; `none` takes at most zero. */
export type Operand = { kind: 'none' | 'path' | 'revision'; max: number }

export type CommandRule = {
	id: CommandRuleId
	/** The literal leading words. */
	words: readonly string[]
	/** The form the prompt shows. */
	spelling: string
	/** A flag is a whole word: `name`, or `name=<value>` when `value` is set. */
	flags: readonly { name: string; value?: 'int' | readonly string[] }[]
	/** `after` follows a literal `--`, only where the rule has it. */
	operands: { before: Operand; after?: Operand }
}

export type CommandAskReason = (typeof COMMAND_ASK_REASONS)[number]

export type CommandReading = { words: readonly string[] } | { because: CommandAskReason }

export type CommandDecision =
	| { decision: 'allow'; because: CommandRuleId }
	| { decision: 'ask'; because: CommandAskReason }

export type CommandDecisionParams = {
	station: RunnableStation
	rawInput: unknown
	worktree: string
	isInside: (path: string) => boolean
	/** Whether a name is there, without following a link. */
	exists?: (path: string) => boolean
}

/** What a name is on the way of a walk: a link with its target, another entry, or none. */
export type PathEntry =
	| { kind: 'link'; target: string }
	| { kind: 'entry' }
	| { kind: 'missing' }
	| { kind: 'unreadable' }

/** Every place a path is met at while it is resolved one link at a time, and the links passed. */
export type PathWalk = { places: readonly string[]; links: readonly string[] }
