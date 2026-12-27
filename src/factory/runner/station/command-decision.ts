import { lstatSync } from 'node:fs'

import { commandReadingOf } from './command-reading.ts'
import {
	COMMAND_INT_VALUE,
	COMMAND_REVISION_WORD,
	COMMAND_RULES,
	STATION_COMMAND_RULES,
} from './command-rules.constants.ts'

import type {
	CommandAskReason,
	CommandDecision,
	CommandDecisionParams,
	CommandRule,
	Operand,
} from './command-rule.types.ts'
import type { RunnableStation } from './station-run.types.ts'

type OperandChecks = Pick<CommandDecisionParams, 'worktree' | 'isInside'> & {
	exists: (path: string) => boolean
}

/** Whether a name is there, a link not followed; a name that cannot be looked at counts as there. */
function isThere(path: string): boolean {
	try {
		lstatSync(path)
		return true
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException
		return code !== 'ENOENT' && code !== 'ENOTDIR'
	}
}

/** The rule of the station's list with the longest literal prefix of the words. */
function ruleOf(params: {
	station: RunnableStation
	words: readonly string[]
}): CommandRule | undefined {
	const { station, words } = params
	if (!Object.hasOwn(STATION_COMMAND_RULES, station)) return undefined

	const listed = STATION_COMMAND_RULES[station]
	const matching = COMMAND_RULES.filter(function startsTheWords(rule) {
		return (
			listed.includes(rule.id) && rule.words.every((word, position) => words[position] === word)
		)
	})

	return matching.sort((first, second) => second.words.length - first.words.length)[0]
}

function isListedFlag(params: { rule: CommandRule; word: string }): boolean {
	const { rule, word } = params

	return rule.flags.some(function spells({ name, value }) {
		if (value === undefined) return word === name
		if (!word.startsWith(`${name}=`)) return false

		const given = word.slice(name.length + 1)
		return value === 'int' ? COMMAND_INT_VALUE.test(given) : value.includes(given)
	})
}

/** The path as text: joining would fold a `..` before it is checked. */
function textPathOf(params: { worktree: string; word: string }): string {
	const { worktree, word } = params
	return word.startsWith('/') ? word : `${worktree}/${word}`
}

function isRevisionShaped(word: string): boolean {
	const hasDotSegment = word.split('/').some(function isDotOrEmpty(segment) {
		return segment === '' || segment === '.' || segment === '..'
	})

	return !hasDotSegment && COMMAND_REVISION_WORD.test(word)
}

/** Why a word cannot be that operand, or nothing when it can. */
function operandRefusalOf(params: {
	kind: Operand['kind']
	word: string
	checks: OperandChecks
}): CommandAskReason | undefined {
	const { kind, word, checks } = params
	const path = textPathOf({ worktree: checks.worktree, word })

	switch (kind) {
		case 'path':
			return checks.isInside(path) ? undefined : 'operand-outside'
		case 'revision':
			// git reads two names of files as a comparison of the files, outside the repository too
			return isRevisionShaped(word) && !checks.exists(path) ? undefined : 'operand-shape'
		default:
			return 'operand-count'
	}
}

/** Why the words after a rule's literal ones are not all its flags and operands, or nothing. */
function argumentsRefusalOf(params: {
	rule: CommandRule
	words: readonly string[]
	checks: OperandChecks
}): CommandAskReason | undefined {
	const { rule, words, checks } = params
	let operand: Operand = rule.operands.before
	let count = 0
	let isAfterSeparator = false

	for (const word of words) {
		if (word === '--' && !isAfterSeparator && rule.operands.after !== undefined) {
			operand = rule.operands.after
			count = 0
			isAfterSeparator = true
			continue
		}

		if (word.startsWith('-')) {
			if (!isAfterSeparator && isListedFlag({ rule, word })) continue
			return 'flag-not-listed'
		}

		count += 1
		if (count > operand.max) return 'operand-count'

		const refusal = operandRefusalOf({ kind: operand.kind, word, checks })
		if (refusal !== undefined) return refusal
	}

	return undefined
}

/** Whether a station's command runs without a person: allowed by a rule of its list, or held with a reason. */
export function commandDecisionOf(params: CommandDecisionParams): CommandDecision {
	const { station, rawInput, worktree, isInside, exists = isThere } = params

	const reading = commandReadingOf({ rawInput })
	if ('because' in reading) return { decision: 'ask', because: reading.because }

	const rule = ruleOf({ station, words: reading.words })
	if (rule === undefined) return { decision: 'ask', because: 'no-rule' }

	const refusal = argumentsRefusalOf({
		rule,
		words: reading.words.slice(rule.words.length),
		checks: { worktree, isInside, exists },
	})
	if (refusal !== undefined) return { decision: 'ask', because: refusal }

	return { decision: 'allow', because: rule.id }
}
