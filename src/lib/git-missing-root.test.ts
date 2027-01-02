/**
 * `readGit` and `readGitBytes` when git did not run or did not end by itself: a missing root, a root that is a file and
 * a killed git are each named, never a TypeError; a status 0 with an input git never read is no error.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	createScratchRepository,
	isolateGitConfig,
	temporaryFolder,
} from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readGit, readGitBytes } from './git.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const HEAD_ARGS = ['rev-parse', 'HEAD']

/** git runs this alias in a shell, which kills the git that started it. */
const KILLED_ARGS = ['-c', 'alias.killed=!kill -KILL $PPID', 'killed']

/** Far more than a pipe holds: git ends before all of it is written. */
const UNREAD_INPUT_LENGTH = 10_000_000

/** A folder that was there and is not: nothing stands at its path. */
function missingRoot(): string {
	return join(temporaryFolder('dialecte-missing-root-'), 'gone')
}

/** A file where the root should be. */
function fileRoot(): string {
	const root = join(temporaryFolder('dialecte-file-root-'), 'file')
	writeFileSync(root, '')
	return root
}

function repositoryRoot(): string {
	isolateGitConfig()
	return createScratchRepository()
}

/** What the read threw, as its name and message; undefined when it threw nothing. */
function thrownBy(read: () => unknown): { name: string; message: string } | undefined {
	try {
		read()
	} catch (error) {
		const { name, message } = error as Error
		return { name, message }
	}
	return undefined
}

const FAILED_SPAWN_CASES = {
	'1.1: readGit, a missing root -> an Error naming the root': {
		prepare: missingRoot,
		read: readGit,
		args: HEAD_ARGS,
		message: (root: string) => `git rev-parse HEAD: no folder ${root}`,
	},
	'1.2: readGitBytes, a missing root -> an Error naming the root': {
		prepare: missingRoot,
		read: readGitBytes,
		args: HEAD_ARGS,
		message: (root: string) => `git rev-parse HEAD: no folder ${root}`,
	},
	'1.3: readGit, a file as root -> the spawn error': {
		prepare: fileRoot,
		read: readGit,
		args: HEAD_ARGS,
		message: () => 'git rev-parse HEAD: spawnSync git ENOTDIR',
	},
	'1.4: readGit, git killed by a signal -> the signal named': {
		prepare: repositoryRoot,
		read: readGit,
		args: KILLED_ARGS,
		message: () => `git ${KILLED_ARGS.join(' ')}: ended by SIGKILL`,
	},
}

describe('readGit and readGitBytes: a git that did not run', function describeFailedSpawns() {
	it.each(Object.entries(FAILED_SPAWN_CASES))(
		'%s',
		{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
		function runsCase(_name, testCase) {
			const root = testCase.prepare()

			const thrown = thrownBy(() => testCase.read({ root, args: testCase.args }))

			expect(thrown).toEqual({ name: 'Error', message: testCase.message(root) })
		},
	)

	it(
		'1.5: readGitBytes, git killed with its input unread -> the signal named, not the broken pipe',
		{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
		function namesSignalDespiteUnreadInput() {
			const root = repositoryRoot()

			const thrown = thrownBy(() =>
				readGitBytes({ root, args: KILLED_ARGS, input: 'x'.repeat(UNREAD_INPUT_LENGTH) }),
			)

			expect(thrown).toEqual({
				name: 'Error',
				message: `git ${KILLED_ARGS.join(' ')}: ended by SIGKILL`,
			})
		},
	)

	it(
		'1.6: readGit, status 0 with an input git never reads -> the output, no throw',
		{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
		function readsOutputDespiteUnreadInput() {
			const root = repositoryRoot()

			const output = readGit({
				root,
				args: ['--version'],
				input: 'x'.repeat(UNREAD_INPUT_LENGTH),
			})

			expect(output).toMatch(/^git version /)
		},
	)
})
