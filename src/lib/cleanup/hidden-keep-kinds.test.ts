/** A path hidden from git status and a settled close target answer their keep with its kind. */
import { LANDING_NOW } from '../../../test/landing-lot.constants.ts'
import { landingLotOf } from '../../../test/landing-lot.ts'
import { landingHostOf } from '../../../test/landing-repository.ts'
import { createScratchRepository, git, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { closeTargetsOf, settleCloseTargets } from '../handover/close-targets.ts'
import { listWorktrees } from '../worktree/add-worktree.ts'
import { hiddenFlagKeepOf } from './throwaway-proof.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('a keep names its kind', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('hiddenFlagKeepOf, a skip-worktree path holding an edit -> files', () => {
		const worktree = createScratchRepository({ 'src/index.ts': 'export const x = 1\n' })
		git({ root: worktree, args: ['update-index', '--skip-worktree', 'src/index.ts'] })
		writeFiles({ root: worktree, files: { 'src/index.ts': 'hidden edit\n' } })

		expect(hiddenFlagKeepOf({ worktree })).toEqual({
			kept: '1 path(s) hidden from git status, first: src/index.ts',
			keepKind: 'files',
		})
	})

	it('settleCloseTargets, a target whose lot is open -> lot', () => {
		const lot = landingLotOf()
		const main = lot.repository.root

		const settled = settleCloseTargets({
			main,
			targets: closeTargetsOf({ main, names: [lot.name], worktrees: listWorktrees(main) }),
			host: landingHostOf({}).host,
			now: LANDING_NOW,
		})

		expect(settled.map((one) => one.keep)).toEqual([
			{ kept: `lot ${lot.name} working: not landed: its work is not in main`, keepKind: 'lot' },
		])
	})
})
