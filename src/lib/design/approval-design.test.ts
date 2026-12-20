/** `approvalDesignOf`: the one reading of a lot's design that `lot approve`, `lot review` and `lot status` share. */
import { join } from 'node:path'

import { STORE_GLOB } from '../../../test/design-workspace.constants.ts'
import { gatedLot } from '../../../test/design-workspace.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { approvalDesignOf } from './design-gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('approvalDesignOf', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a worktree path that does not exist -> the reason is the base no-commit line, no route', () => {
		const lot = gatedLot({ declared: [STORE_GLOB] })
		const worktree = join(temporaryFolder('approval-design-'), 'never-created')

		expect(approvalDesignOf({ lotFolder: lot.lotFolder, worktree })).toEqual({
			reason: `the repository at ${worktree} has no commit yet: the lot is measured from its base, commit a base first`,
			next: undefined,
		})
	})
})
