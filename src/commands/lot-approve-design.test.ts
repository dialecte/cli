/** `lot approve` holds the lot to its design (DESIGN-GATE section 3): a design not letting the lot go on is a reason. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { STORE_GLOB, STORE_NEED } from '../../test/design-workspace.constants.ts'
import { approvedDesign, gatedLot } from '../../test/design-workspace.ts'
import { deleteTreeObject } from '../../test/presence.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { approvalRefusals } from './lot-approve-readiness.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GatedLot } from '../../test/design-workspace.types.ts'
import type { ReopenRead } from './lot-approve.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The reopen check answering that no reopen stands in the way. */
const NO_REOPEN: ReopenRead = { reason: undefined }

/** What `lot approve` would refuse the lot for, its pull request open and green at the head it landed. */
function refusalsOf(lot: GatedLot): string[] {
	const head = git({ root: lot.root, args: ['rev-parse', 'HEAD'] }).trim()
	return approvalRefusals({
		place: {
			lot: lot.name,
			lotFolder: lot.lotFolder,
			worktree: lot.root,
			branch: 'main',
			baseRef: 'main',
			state: 'working',
		},
		changeRequest: {
			number: 7,
			url: 'https://host.test/pull/7',
			title: 'feat: x',
			body: '',
			state: 'open',
			draft: true,
			queued: false,
			head,
		},
		checks: {
			head,
			state: 'green',
			failing: [],
			pending: [],
			checks: [{ name: 'ci-ok', outcome: 'passed' }],
		},
		landed: head,
		queue: undefined,
		reopenRead: NO_REOPEN,
	})
}

describe('lot approve - the design', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a design missing -> its reasons hold design missing and why', () => {
		const lot = gatedLot({ declared: [STORE_GLOB] })

		expect(refusalsOf(lot)).toEqual([
			`design missing (shared ${STORE_GLOB}): dialecte lot design ${lot.name} --from <DESIGN.md>, then approve it from the main checkout: dialecte lot design ${lot.name} --approve --by <who>`,
		])
	})

	it('a design approved for the need -> no design reason', () => {
		const lot = gatedLot({ declared: [STORE_GLOB] })
		approvedDesign({ lot, need: STORE_NEED })

		expect(refusalsOf(lot)).toEqual([])
	})

	it('A-7 a change whose test code cannot be read -> the read is the design reason, nothing else', () => {
		const lot = gatedLot({ declared: [STORE_GLOB] })
		const base = git({ root: lot.root, args: ['rev-parse', 'main'] }).trim()
		git({ root: lot.root, args: ['checkout', '-q', '-b', 'feat'] })
		writeFileSync(join(lot.root, 'feature.txt'), 'x\n')
		git({ root: lot.root, args: ['add', '-A'] })
		git({ root: lot.root, args: ['commit', '-q', '-m', 'feat: x'] })
		deleteTreeObject({ root: lot.root, commit: base })

		expect(refusalsOf(lot)).toEqual([
			`the change's test code cannot be read: git diff ${base} failed in ${lot.root}`,
		])
	})
})
