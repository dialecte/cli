/** `endedBySignalOf` on real spawns: the signal is told, except when node itself stopped the child at one of its limits. */
import { spawnSync } from 'node:child_process'

import { endedBySignalOf } from './ended-by-signal.ts'

import { describe, expect, it } from 'vitest'

/** Far more than a pipe or a socket pair holds. */
const UNREAD_INPUT_LENGTH = 1_000_000

const KILLS_ITSELF = ['-c', 'kill -KILL $$']

const ENDED_CASES = {
	'R4: ended by a signal, no input -> the signal': {
		command: 'sh',
		args: KILLS_ITSELF,
		options: {},
		expected: 'ended by SIGKILL',
	},
	'R4: ended by a signal, 1 MB unread -> the signal': {
		command: 'sh',
		args: KILLS_ITSELF,
		options: { input: 'x'.repeat(UNREAD_INPUT_LENGTH) },
		expected: 'ended by SIGKILL',
	},
	'R5: stopped at maxBuffer -> undefined': {
		command: 'sh',
		args: ['-c', 'exec cat /dev/zero'],
		options: { maxBuffer: 1000 },
		expected: undefined,
	},
	'R5: stopped at the timeout -> undefined': {
		command: 'sh',
		args: ['-c', 'exec sleep 5'],
		options: { timeout: 100 },
		expected: undefined,
	},
	'R5: command not found -> undefined': {
		command: 'dialecte-no-such-command',
		args: [],
		options: {},
		expected: undefined,
	},
	'R5: exit 3 -> undefined': {
		command: 'sh',
		args: ['-c', 'exit 3'],
		options: {},
		expected: undefined,
	},
}

describe('endedBySignalOf', function describeEndedBySignal() {
	it.each(Object.entries(ENDED_CASES))('%s', function runsCase(_name, testCase) {
		const { error, signal } = spawnSync(testCase.command, testCase.args, testCase.options)

		expect(endedBySignalOf({ error, signal })).toBe(testCase.expected)
	})
})
