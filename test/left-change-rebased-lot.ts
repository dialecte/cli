/**
 * The lots of the rebase rows: a red-receipted base file whose lot change is rebased onto a base branch that moved on.
 * Real git only: the lot's change committed in its worktree, the base branch advanced in the main checkout, then
 * `git rebase`.
 */
import { spawnSync } from 'node:child_process'
import { basename } from 'node:path'

import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import {
	BASE_GAINED_FILE,
	BASE_GAINED_TEXT,
	UNTOUCHED_TEST_FILE,
} from './left-change-lot.constants.ts'
import { redInF } from './orphaned-reds-lot.ts'
import {
	A4B_CALL,
	A4_CALL,
	A4_RED_AT,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_PRODUCTION,
	SUM_CALL,
} from './retire-lot.constants.ts'
import { retireTestOf } from './retire-lot.ts'
import { git, writeFiles } from './scratch-repository.ts'

import type { StrandedLot } from './retire-lot.types.ts'

/** The lot's change to `RETIRE_FILE` committed in its worktree. */
function commitLotChange(params: { stranded: StrandedLot }): void {
	const root = params.stranded.lot.worktree
	git({ root, args: ['add', RETIRE_FILE] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'test: the lot change'] })
}

/** The base branch (`main`, in the main checkout) advanced with `RETIRE_FILE` holding `calls`. */
function advanceBase(params: { stranded: StrandedLot; calls: string[] }): void {
	const root = params.stranded.lot.start.repository
	writeFiles({ root, files: { [RETIRE_FILE]: retireTestOf(params.calls) } })
	git({ root, args: ['add', RETIRE_FILE] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'test: the base moved on'] })
}

/**
 * A4 red in the base's file; the base branch then holds exactly the file as the lot froze it, and the lot is rebased
 * onto it: the lot's change is already in the base (git drops the commit, nothing left to change).
 */
export async function rebasedOntoItsOwnChangeLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	commitLotChange({ stranded })
	advanceBase({ stranded, calls: [SUM_CALL, A4_CALL] })
	git({ root: stranded.lot.worktree, args: ['rebase', 'main'] })
	return stranded
}

/**
 * A4 red in the base's file; the base branch edits the same place; the lot's rebase conflicts and the lot resolves it
 * to the base's text: the file equals the base, its red froze other text.
 */
export async function conflictResolvedToBaseLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	commitLotChange({ stranded })
	advanceBase({ stranded, calls: [SUM_CALL, A4B_CALL] })
	const root = stranded.lot.worktree
	const rebase = spawnSync('git', ['rebase', 'main'], { cwd: root, encoding: 'utf8' })
	if (rebase.status === 0) throw new Error('the rebase was expected to conflict')
	writeFiles({ root, files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4B_CALL]) } })
	git({ root, args: ['add', RETIRE_FILE] })
	const resumed = spawnSync('git', ['-c', 'core.editor=true', 'rebase', '--continue'], {
		cwd: root,
		encoding: 'utf8',
	})
	// a resolution equal to the base leaves an empty commit: git stops there, and the lot skips it
	if (resumed.status !== 0) git({ root, args: ['rebase', '--skip'] })
	return stranded
}

/** The base branch advanced with `file` written (`text` given) or removed (none), committed in the main checkout. */
function advanceBaseFile(params: { stranded: StrandedLot; file: string; text?: string }): void {
	const root = params.stranded.lot.start.repository
	if (params.text === undefined) git({ root, args: ['rm', '-q', params.file] })
	else {
		writeFiles({ root, files: { [params.file]: params.text } })
		git({ root, args: ['add', params.file] })
	}
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'test: the base moved on'] })
}

/** A4 red in the base's file, the change committed; the base branch gains another file; the lot is rebased onto it. */
export async function rebasedOntoOtherFileEditLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	commitLotChange({ stranded })
	advanceBaseFile({ stranded, file: BASE_GAINED_FILE, text: BASE_GAINED_TEXT })
	git({ root: stranded.lot.worktree, args: ['rebase', 'main'] })
	return stranded
}

/** A4 red in the base's file beside an untouched base test file, the change committed; the base deletes that other file; rebased. */
export async function rebasedOntoOtherFileDeletedLotOf(): Promise<StrandedLot> {
	const lot = await rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL]),
			[UNTOUCHED_TEST_FILE]: retireTestOf([SUM_CALL]),
		},
		source: { canned: true },
		rebuilt: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]) },
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	const stranded = { lot, name: basename(lot.lotFolder) }
	commitLotChange({ stranded })
	advanceBaseFile({ stranded, file: UNTOUCHED_TEST_FILE })
	git({ root: lot.worktree, args: ['rebase', 'main'] })
	return stranded
}
