/** `tryDeriveLotRiskClass`: a base whose package.json git cannot read is no class, and the warning line names the read. */

import { deleteBlobObject } from '../../../test/blob-gone.ts'
import { createBriefWorkspace, writeStoreLot } from '../../../test/brief-workspace.ts'
import { addWorktreeFolder } from '../../../test/lot-stores.ts'
import { commitFiles } from '../../../test/rules-lot-worktree.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { tryDeriveLotRiskClass } from './derive-lot-risk-class.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT_NAME = '0092-repo-unread'

const DERIVE_CASES = {
	'G7: the lot base lists package.json but its blob is gone -> not derived, the warning line carries the read':
		{
			prepare: () => {
				const workspace = createBriefWorkspace()
				const { repository } = workspace
				commitFiles({
					root: repository,
					files: {
						'package.json': `${JSON.stringify({ name: 'derive-blob-gone', dialecte: { risk: { high: ['src/gone/**'] } } })}\n`,
					},
					message: 'chore: package',
				})
				const cut = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
				const worktree = addWorktreeFolder({ workspace, folderName: LOT_NAME })
				const folder = writeStoreLot({
					workspace,
					name: LOT_NAME,
					scope: ['src/'],
					worktree,
					repository,
					base: { ref: 'main', commit: cut },
				})
				deleteBlobObject({ root: repository, commit: cut, path: 'package.json' })
				return { folder, worktree, cut }
			},
		},
}

describe(
	'tryDeriveLotRiskClass: a base that cannot be read',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each(Object.entries(DERIVE_CASES))('%s', (_title, row) => {
			const { folder, worktree, cut } = row.prepare()

			expect(tryDeriveLotRiskClass({ folder, cwd: worktree })).toEqual({
				warning: `! risk class not derived: the shared areas of the base cannot be read: git show ${cut}:./package.json in ${worktree}`,
			})
		})
	},
)
