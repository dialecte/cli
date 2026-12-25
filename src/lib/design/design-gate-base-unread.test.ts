/** `approvalDesignOf` (through `designGateOf`): a base whose package.json git cannot read is refused naming the read. */
import { blobGoneLot } from '../../../test/blob-gone-lot.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { approvalDesignOf } from './design-gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const GATE_CASES = {
	'G2: the lot has no design and its base lists package.json but its blob is gone -> the reason is the unread line of the read, no route, never the missing-design reason':
		{ worktree: 'real' as const },
}

describe(
	'approvalDesignOf: a base that cannot be read',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each(Object.entries(GATE_CASES))('%s', (_title, row) => {
			const lot = blobGoneLot({ worktree: row.worktree })

			expect(approvalDesignOf({ lotFolder: lot.lotFolder, worktree: lot.worktree })).toEqual({
				reason: `the shared areas of the base cannot be read: git show ${lot.base}:./package.json in ${lot.worktree}`,
				next: undefined,
			})
		})
	},
)
