/**
 * `lot status` of a lot landed through its change request reads the worktree as the commit-first hold does: a path not
 * committed, untracked included, makes the next line the commit command, first, whatever the head says.
 */
import { commitAfterLanding, readyLot, statusNextOf } from '../../test/landed-status-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { LANDED_NEXT_COMMANDS } from '../lib/store/lot-next.constants.ts'

import { describe, expect, it } from 'vitest'

const COMMIT = fillMessage({ template: LANDED_NEXT_COMMANDS.commit, values: { name: LOT_NAME } })

describe(
	'lot status - an uncommitted path of a landed lot',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('the worktree at the landed head, only an untracked file -> the commit command', () => {
			const lot = readyLot()
			writeFiles({ root: lot.worktree, files: { 'src/new.ts': 'export {}\n' } })

			expect(statusNextOf(lot)).toBe(COMMIT)
		})

		it('a commit past the landed head and an untracked file -> the commit command, not land', () => {
			const lot = readyLot()
			commitAfterLanding(lot)
			writeFiles({ root: lot.worktree, files: { 'src/new.ts': 'export {}\n' } })

			expect(statusNextOf(lot)).toBe(COMMIT)
		})
	},
)
