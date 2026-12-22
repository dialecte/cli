/** `readBaseDeclaredHigh`: a base's `dialecte.risk.high` list through git (RCL-1 step 2). */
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
})
