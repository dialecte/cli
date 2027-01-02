/** What the option check of a `lot` line reads: the verbs it asks, what it lets through, what an option word is. */
import { LOT_REMOVE_KEYS } from './lot.constants.ts'

/**
 * The verbs asked whether they take each option: they would drop an unknown one, or take it for a text. The other verbs
 * refuse one already, in their own words.
 */
export const LOT_OPTION_CHECKED_VERBS: readonly string[] = [
	'land',
	'close',
	'prune',
	'exempt',
	'accept',
	'revised',
	'gone',
	'voided',
	'moved',
]

/** The verbs whose `--remove <entry>` form reads its entry as it stands, one an older cli wrote as an option too. */
export const LOT_REMOVE_VERBS: readonly string[] = Object.keys(LOT_REMOVE_KEYS)

/** The fault of a `--remove` written after another word, which the verb would take for a text. */
export const LOT_REMOVE_NOT_FIRST = '--remove comes first'

/**
 * The options a `lot` verb accepts that no usage line names: `land --draft`, which answers its own refusal, and
 * `land --json`, which the busy refusal prints.
 */
export const LOT_HIDDEN_OPTIONS: Readonly<Record<string, readonly string[]>> = {
	land: ['draft', 'json'],
}

/**
 * A whole word that reads as an option: `--`, `--Dry-Run`, `--x=1`, `-n`, `-n=1`. `-1` is none, nor is a text with a
 * blank in it.
 */
export const OPTION_WORD_PATTERN = /^(?:--|--?[A-Za-z][\w-]*(?:=\S*)?)$/

/** The one line a refused `lot` line answers. */
export const LOT_OPTION_REFUSAL = 'lot {verb}: {fault}: nothing run'
