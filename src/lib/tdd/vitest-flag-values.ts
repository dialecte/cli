import {
	VITEST_BOOLEAN_FLAGS,
	VITEST_BOOLEAN_VALUES,
	VITEST_DASHED_SEGMENT_PATTERN,
	VITEST_LONG_FLAG_PREFIX,
	VITEST_VALUE_FLAGS,
} from './tdd.constants.ts'

/**
 * The arguments of one vitest command (the words past the vitest word) without the values its options take: what is
 * left are the words that may be files. A value option takes the next word unless it starts with `-`; a boolean
 * option takes a following `true` or `false` only. Applied once: the result keeps each option, so a second pass would
 * let a kept option take the next real word.
 */
export function withoutFlagValues(params: { words: readonly string[] }): string[] {
	const { words } = params
	const kept: string[] = []
	for (let index = 0; index < words.length; index++) {
		const word = words[index] as string
		kept.push(word)
		const next = words[index + 1]
		if (next !== undefined && takesValue({ flag: word, next })) index++
	}
	return kept
}

/** The option takes `next` as its value. */
function takesValue(params: { flag: string; next: string }): boolean {
	const { flag, next } = params
	if (next.startsWith('-')) return false
	if (VITEST_VALUE_FLAGS.includes(flag) || VITEST_VALUE_FLAGS.includes(camelSpelling(flag)))
		return true
	return VITEST_BOOLEAN_FLAGS.includes(flag) && VITEST_BOOLEAN_VALUES.includes(next)
}

/** `--test-timeout` as vitest's parser names it afterwards, `--testTimeout`; a word that is no long option as it is. */
function camelSpelling(flag: string): string {
	if (!flag.startsWith(VITEST_LONG_FLAG_PREFIX)) return flag
	return (
		VITEST_LONG_FLAG_PREFIX +
		flag
			.slice(VITEST_LONG_FLAG_PREFIX.length)
			.replace(VITEST_DASHED_SEGMENT_PATTERN, (_match, letter: string) => letter.toUpperCase())
	)
}
