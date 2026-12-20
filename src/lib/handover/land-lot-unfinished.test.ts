/**
 * `lot land` when the host refuses to open the change request after the push: the branch is pushed, so the line says
 * so, names the pushed head, and says that landing again finishes the landing.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { landingRepository, recordingHost } from '../../../test/land-lot.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { landLot } from './land-lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'landLot: the host refusing to open after the push',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('the host refusing to open after the push -> exit 1, the line names the reason, the pushed head and lot land again', () => {
			const repository = landingRepository()
			const head = git({ root: repository.worktree, args: ['rev-parse', 'HEAD'] }).trim()
			const refusing = recordingHost({ refusals: { openChangeRequest: 'gh pr create: offline' } })

			const result = landLot({
				...repository,
				lot: '0001-repo-x',
				branch: 'feat/x',
				base: 'main',
				host: refusing.host,
				now: new Date('2026-11-16T03:00:00Z'),
			})

			expect({
				exitCode: result.exitCode,
				lines: result.lines,
				landing: JSON.parse(readFileSync(join(repository.lotFolder, 'landing.json'), 'utf8')),
			}).toEqual({
				exitCode: 1,
				lines: [
					`pushed feat/x ${head.slice(0, 12)}`,
					`lot land: gh pr create: offline; the branch is pushed at ${head.slice(0, 12)} and its change request may be open: dialecte lot land 0001-repo-x again finishes the landing (it reuses an open one)`,
				],
				landing: { schema: 1, branch: 'feat/x', head },
			})
		})
	},
)
