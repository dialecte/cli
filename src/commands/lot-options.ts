/** A `lot` line checked for its options before its verb runs, so an option it does not know never lets it act. */
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { END_OF_OPTIONS, JSON_OPTION } from '../lib/command-map/verb-options.constants.ts'
import { optionFaultOf, verbOptionsOf } from '../lib/command-map/verb-options.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { lotRefusalExit } from '../lib/store/lot-exits.ts'
import {
	LOT_HIDDEN_OPTIONS,
	LOT_OPTION_CHECKED_VERBS,
	LOT_OPTION_REFUSAL,
	LOT_REMOVE_NOT_FIRST,
	LOT_REMOVE_VERBS,
	OPTION_WORD_PATTERN,
} from './lot-options.constants.ts'
import { LOT_REMOVE_OPTION } from './lot.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'

/**
 * The refusal (exit 2) of a `lot` line, its verb first: a value option followed by an option word, or a one-dash option
 * given as a word, for every verb; an option the verb does not take, for `LOT_OPTION_CHECKED_VERBS`; then, for
 * `LOT_REMOVE_VERBS`, a `--remove` that is not the first word. Undefined when the verb may run, and for a line of those
 * verbs whose first word is `--remove`, which is not checked.
 */
export function lotOptionRefusalOf(params: { argv: readonly string[] }): CommandResult | undefined {
	const [verb = '', ...words] = params.argv
	const isRemoveVerb = LOT_REMOVE_VERBS.includes(verb)
	if (isRemoveVerb && words[0] === LOT_REMOVE_OPTION) return undefined
	const fault =
		wordFaultOf({ verb, words }) ??
		(LOT_OPTION_CHECKED_VERBS.includes(verb)
			? optionFaultOf({ name: 'lot', argv: params.argv, hidden: LOT_HIDDEN_OPTIONS })
			: undefined) ??
		(isRemoveVerb && words.includes(LOT_REMOVE_OPTION) ? LOT_REMOVE_NOT_FIRST : undefined)
	if (fault === undefined) return undefined
	return lotRefusalExit({
		lines: [fillMessage({ template: LOT_OPTION_REFUSAL, values: { verb, fault } })],
		json: words.includes(`--${JSON_OPTION}`),
	})
}

/** A value option followed by an option word, or a one-dash option outside a value; the words after `--` are text. */
function wordFaultOf(params: { verb: string; words: readonly string[] }): string | undefined {
	const { verb, words } = params
	const { valueOptions } = verbOptionsOf({
		name: 'lot',
		usage: COMMAND_MAP.lot.usage,
		accepted: [verb],
	})
	for (let index = 0; index < words.length; index++) {
		const word = words[index]
		if (word === END_OF_OPTIONS) return undefined
		if (!word.startsWith('--')) {
			if (OPTION_WORD_PATTERN.test(word)) return `unknown option ${word}`
			continue
		}
		if (!valueOptions.includes(word.slice(2))) continue
		if (OPTION_WORD_PATTERN.test(words[index + 1] ?? '')) return `${word} needs a value`
		index++
	}
	return undefined
}
