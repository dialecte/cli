/** `lot status` of a landed lot: what the worktree reading counts already, and what it never counts. */
import { appendFileSync } from 'node:fs'

import { readyLot, statusNextOf } from '../../test/landed-status-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { LANDED_NEXT_COMMANDS } from '../lib/store/lot-next.constants.ts'
import { LOT_FOLDER_EXCLUDE } from '../lib/worktree/worktree.constants.ts'

import { describe, expect, it } from 'vitest'

import type { ReadyLot } from '../../test/landed-status-lot.types.ts'

const COMMIT = fillMessage({ template: LANDED_NEXT_COMMANDS.commit, values: { name: LOT_NAME } })
const REVIEW = fillMessage({ template: LANDED_NEXT_COMMANDS.review, values: { name: LOT_NAME } })

/** The repository's exclude file, shared by its worktrees. */
function excludeFileOf(lot: ReadyLot): string {
	return git({
		root: lot.worktree,
		args: ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude'],
	}).trim()
}

describe(
	'lot status - what counts as uncommitted for a landed lot',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a staged-only new file -> the commit command', () => {
			const lot = readyLot()
			writeFiles({ root: lot.worktree, files: { 'src/new.ts': 'export {}\n' } })
			git({ root: lot.worktree, args: ['add', 'src/new.ts'] })

			expect(statusNextOf(lot)).toBe(COMMIT)
		})

		it('an unstaged edit of a tracked file -> the commit command', () => {
			const lot = readyLot()
			writeFiles({ root: lot.worktree, files: { 'src/x.ts': 'export const x = 3\n' } })

			expect(statusNextOf(lot)).toBe(COMMIT)
		})

		it('an ignored file -> not the commit command (the review one)', () => {
			const lot = readyLot()
			appendFileSync(excludeFileOf(lot), 'ignored.log\n')
			writeFiles({ root: lot.worktree, files: { 'ignored.log': 'noise\n' } })

			expect(statusNextOf(lot)).toBe(REVIEW)
		})

		it('the lot declaration the engine writes, excluded as lot start excludes it -> not the commit command', () => {
			const lot = readyLot()
			appendFileSync(excludeFileOf(lot), `${LOT_FOLDER_EXCLUDE}\n`)
			writeFiles({ root: lot.worktree, files: { '.dialecte/lot.json': '{}\n' } })

			expect(statusNextOf(lot)).toBe(REVIEW)
		})
	},
)
