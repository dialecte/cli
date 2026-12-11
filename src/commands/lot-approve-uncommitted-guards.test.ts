/** `lot approve` of a worktree with no uncommitted change approves as before (the commit-first hold does not refuse it). */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { REVIEWER } from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { CI_RECORD_FILE } from '../lib/landing/ci-record.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotApprove } from './lot-approve.ts'

import { describe, expect, it } from 'vitest'

describe('lot approve - a committed worktree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a clean tree, green checks on the landed head -> approved, exit 0', () => {
		const lot = landedLot()
		const { host } = recordingHost({
			existing: lot.changeRequest,
			checks: {
				head: lot.head,
				state: 'green',
				failing: [],
				pending: [],
				checks: [{ name: 'ci-ok', outcome: 'passed' }],
			},
		})

		const result = runLotApprove({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--by', REVIEWER],
			host,
			now: new Date('2026-11-17T10:00:00Z'),
		})

		expect(result.exitCode).toBe(0)
		expect(existsSync(join(lot.lotFolder, STORE_FILES.approvals))).toBe(true)
		expect(existsSync(join(lot.lotFolder, CI_RECORD_FILE))).toBe(true)
	})
})
