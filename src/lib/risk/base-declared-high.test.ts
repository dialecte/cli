/** `readBaseDeclaredHigh`: a base's `dialecte.risk.high` list through git (RCL-1 step 2). */
import { deleteBlobObject } from '../../../test/blob-gone.ts'
import { createBriefWorkspace } from '../../../test/brief-workspace.ts'
import { commitFiles } from '../../../test/rules-lot-worktree.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readBaseDeclaredHigh } from './base-declared-high.ts'

import { describe, expect, it } from 'vitest'

describe('readBaseDeclaredHigh', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('H-4: a base commit whose package.json declares globs -> those globs, in its order, through git', () => {
		const { repository } = createBriefWorkspace()
		commitFiles({
			root: repository,
			files: {
				'package.json': `${JSON.stringify({ name: 'demo-package', dialecte: { risk: { high: ['src/a/**', 'src/e/**'] } } })}\n`,
			},
			message: 'chore: package',
		})
		const base = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
		commitFiles({
			root: repository,
			files: { 'package.json': `${JSON.stringify({ name: 'demo-package' })}\n` },
			message: 'chore: the list dropped after the base',
		})

		expect(readBaseDeclaredHigh({ root: repository, base })).toEqual(['src/a/**', 'src/e/**'])
	})

	it('R3: a base commit that lists package.json whose blob git cannot read -> unread, the read and the text named, never none', () => {
		const { repository } = createBriefWorkspace()
		commitFiles({
			root: repository,
			files: {
				'package.json': `${JSON.stringify({ name: 'blob-gone-package', dialecte: { risk: { high: ['src/gone/**'] } } })}\n`,
			},
			message: 'chore: package',
		})
		const base = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
		deleteBlobObject({ root: repository, commit: base, path: 'package.json' })

		expect(readBaseDeclaredHigh({ root: repository, base })).toEqual({
			unread: {
				read: `git show ${base}:./package.json in ${repository}`,
				text: `the shared areas of the base cannot be read: git show ${base}:./package.json in ${repository}`,
			},
		})
	})
})
