import {
	COMMAND_LENGTH_LIMIT,
	COMMAND_PLAIN_WORD,
	COMMAND_RAW_INPUT_KEYS,
} from './command-rules.constants.ts'

import type { CommandReading } from './command-rule.types.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPlainWord(word: string): boolean {
	// zsh expands `=name` to the path of a program
	return COMMAND_PLAIN_WORD.test(word) && !word.startsWith('=')
}

/** Reads the input of a command request as the plain words of one command, or says why not. */
export function commandReadingOf(params: { rawInput: unknown }): CommandReading {
	const { rawInput } = params
	if (!isRecord(rawInput)) return { because: 'not-plain' }

	const hasExtraKey = Object.keys(rawInput).some(function isUnknown(key) {
		return !COMMAND_RAW_INPUT_KEYS.includes(key)
	})
	if (hasExtraKey) return { because: 'extra-input' }

	const { command } = rawInput
	if (typeof command !== 'string' || command.length > COMMAND_LENGTH_LIMIT) {
		return { because: 'not-plain' }
	}

	// An empty word, from a leading, trailing or double space, is not a plain word
	const words = command.split(' ')
	if (!words.every(isPlainWord)) return { because: 'not-plain' }

	return { words }
}
