/** `probeFileAtRef`: a file at a commit is read, or the commit lists no such path, or the read failed. */

import { deleteBlobObject } from '../../test/blob-gone.ts'
import { deleteTreeObject } from '../../test/presence.ts'
import { createScratchRepository, git, isolateGitConfig } from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { probeFileAtRef } from './git.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PACKAGE_TEXT = '{\n\t"name": "file-at-ref-demo"\n}\n'

/** A repository whose one commit holds `package.json` (a text of its own); the repository and the commit's sha. */
function packageRepository(): { root: string; sha: string } {
	isolateGitConfig()
	const root = createScratchRepository({ 'package.json': PACKAGE_TEXT })
	return { root, sha: git({ root, args: ['rev-parse', 'HEAD'] }).trim() }
}

const FILE_CASES = {
	'F1: the file at the base commit -> yes with its text': {
		prepare: packageRepository,
		ref: (scene: { root: string; sha: string }) => scene.sha,
		expected: () => ({ yes: PACKAGE_TEXT }),
	},
	'F2: a good commit that lists no package.json -> git says no': {
		prepare: () => {
			isolateGitConfig()
			const root = createScratchRepository()
			return { root, sha: git({ root, args: ['rev-parse', 'HEAD'] }).trim() }
		},
		ref: (scene: { root: string; sha: string }) => scene.sha,
		expected: () => ({ no: true }),
	},
	'F3: the commit whose tree object is gone -> failed, the listing read named': {
		prepare: () => {
			const scene = packageRepository()
			deleteTreeObject({ root: scene.root, commit: scene.sha })
			return scene
		},
		ref: (scene: { root: string; sha: string }) => scene.sha,
		expected: (scene: { root: string; sha: string }) => ({
			failed: true,
			read: `git ls-tree --name-only ${scene.sha} -- package.json in ${scene.root}`,
		}),
	},
	'F4: a ref that names no commit -> failed, the listing read named': {
		prepare: packageRepository,
		ref: () => 'no-such-ref',
		expected: (scene: { root: string; sha: string }) => ({
			failed: true,
			read: `git ls-tree --name-only no-such-ref -- package.json in ${scene.root}`,
		}),
	},
	'F5: the commit lists package.json but its blob is gone -> failed, the show read named': {
		prepare: () => {
			const scene = packageRepository()
			deleteBlobObject({ root: scene.root, commit: scene.sha, path: 'package.json' })
			return scene
		},
		ref: (scene: { root: string; sha: string }) => scene.sha,
		expected: (scene: { root: string; sha: string }) => ({
			failed: true,
			read: `git show ${scene.sha}:./package.json in ${scene.root}`,
		}),
	},
}

describe('probeFileAtRef', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(Object.entries(FILE_CASES))('%s', (_title, row) => {
		const scene = row.prepare()

		expect(probeFileAtRef({ root: scene.root, ref: row.ref(scene), path: 'package.json' })).toEqual(
			row.expected(scene),
		)
	})
})
