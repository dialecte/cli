/** `probeGit`: git's yes, git's own no (a status the caller listed), and a read that failed, never mixed. */
import {
	createScratchRepository,
	git,
	isolateGitConfig,
	temporaryFolder,
} from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { probeGit } from './git.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A repository whose HEAD is unborn: no commit yet. */
function emptyRepository(): string {
	isolateGitConfig()
	const root = createScratchRepository()
	git({ root, args: ['checkout', '-q', '--orphan', 'unborn'] })
	return root
}

/** A repository on `main` with one commit, and that commit's sha. */
function committedRepository(): { root: string; sha: string } {
	isolateGitConfig()
	const root = createScratchRepository()
	return { root, sha: git({ root, args: ['rev-parse', 'HEAD'] }).trim() }
}

const COMMIT_ARGS = ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']

const PROBE_CASES = {
	'P1: no commit yet, status 1 listed in noExit -> git says no': {
		prepare: () => ({ root: emptyRepository(), sha: '' }),
		args: COMMIT_ARGS,
		noExit: [1],
		expected: () => ({ no: true }),
	},
	'P2: a good commit, status 0 -> yes with the output as git wrote it': {
		prepare: committedRepository,
		args: COMMIT_ARGS,
		noExit: [1],
		expected: ({ sha }: { root: string; sha: string }) => ({ yes: `${sha}\n` }),
	},
	'P3: a folder that is no repository, status 128 not listed -> failed, the read named': {
		prepare: () => ({ root: temporaryFolder('dialecte-not-a-repository-'), sha: '' }),
		args: COMMIT_ARGS,
		noExit: [1],
		expected: ({ root }: { root: string; sha: string }) => ({
			failed: true,
			read: `git rev-parse --verify --quiet HEAD^{commit} in ${root}`,
		}),
	},
	'P5: no commit yet, no status listed in noExit -> failed, the read named, never no': {
		prepare: () => ({ root: emptyRepository(), sha: '' }),
		args: COMMIT_ARGS,
		noExit: [],
		expected: ({ root }: { root: string; sha: string }) => ({
			failed: true,
			read: `git rev-parse --verify --quiet HEAD^{commit} in ${root}`,
		}),
	},
	'P4: git absent from PATH -> failed, the read named, never a throw': {
		prepare: () => {
			const scene = committedRepository()
			vi.stubEnv('PATH', temporaryFolder('dialecte-empty-path-'))
			return scene
		},
		args: COMMIT_ARGS,
		noExit: [1],
		expected: ({ root }: { root: string; sha: string }) => ({
			failed: true,
			read: `git rev-parse --verify --quiet HEAD^{commit} in ${root}`,
		}),
	},
}

describe('probeGit', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(Object.entries(PROBE_CASES))('%s', (_title, row) => {
		const scene = row.prepare()

		expect(probeGit({ root: scene.root, args: row.args, noExit: row.noExit })).toEqual(
			row.expected(scene),
		)
	})
})
