/** `runRecordGit` when git gave no status with its input unread: the signal is told, an output over the limit keeps its text. */
import { temporaryRepository } from './__tests__/record-repository.ts'
import { runRecordGit } from './record-git.ts'

import { describe, expect, it } from 'vitest'

/** Far more than a pipe or a socket pair holds: git ends before all of it is written. */
const UNREAD_INPUT_LENGTH = 1_000_000

const NO_STATUS_CASES = {
	'R1: git ended by a signal, its input unread -> the signal named': {
		// git runs this alias in a shell, which kills the git that started it
		setting: 'alias.killed=!kill -KILL $PPID',
		command: 'killed',
		why: 'git killed: ended by SIGKILL',
	},
	'R2: output over the limit, input unread -> the limit named': {
		setting: 'alias.flood=!exec cat /dev/zero',
		command: 'flood',
		why: 'git flood: output larger than 100000000 bytes',
	},
}

describe('runRecordGit: a git that gave no status', function describeNoStatus() {
	it.each(Object.entries(NO_STATUS_CASES))('%s', function runsCase(_name, testCase) {
		const root = temporaryRepository()

		const run = runRecordGit({
			root,
			args: [testCase.command],
			settings: [testCase.setting],
			input: 'x'.repeat(UNREAD_INPUT_LENGTH),
		})

		expect(run).toEqual({ ok: false, status: null, why: testCase.why })
	})
})
