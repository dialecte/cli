/**
 * `lot approve` holds first that the lot worktree has no uncommitted change: refused before the host is asked and before
 * anything is recorded (no approval, no checks read in ci.jsonl), nothing queued.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { commitFirstLineFor } from '../../test/commit-first.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { REVIEWER } from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { CI_RECORD_FILE } from '../lib/landing/ci-record.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotApprove } from './lot-approve.ts'

import { describe, expect, it } from 'vitest'

const UNTRACKED = 'src/new.ts'

describe(
	'lot approve - an uncommitted worktree is refused first',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('an untracked file on an approvable lot with its change request landed -> exit 1, the approve line, the host never asked, nothing recorded', () => {
			const lot = landedLot()
			writeFiles({ root: lot.worktree, files: { [UNTRACKED]: 'export {}\n' } })
			const { host, calls } = recordingHost({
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

			expect(result.exitCode).toBe(1)
			expect(result.output).toBe(
				commitFirstLineFor({ verb: 'approve', lot: LOT_NAME, paths: [UNTRACKED] }),
			)
			expect(result.output).toContain(UNTRACKED)
			expect(calls).toEqual([])
			expect(existsSync(join(lot.lotFolder, STORE_FILES.approvals))).toBe(false)
			expect(existsSync(join(lot.lotFolder, CI_RECORD_FILE))).toBe(false)
		})
	},
)
