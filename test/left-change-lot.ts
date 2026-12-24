/**
 * The lots and reads of the left-change rows: a red-receipted test file that left the lot's change (deleted whole, or
 * restored to the base's text), read by the gate's tdd step, `tdd green`, `tdd status` and the commit hook. Real verbs
 * only (`lot start`, `tdd red`, `tdd green`, `lot accept`); the expected text is the design's stable prefix.
 */
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { ledgerPath } from '../src/lib/tdd/tdd-files.ts'
import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { TWO_PROJECTS_CONFIG, VITEST_CONFIG_FILE } from './case-listing-failure.constants.ts'
import {
	ACCEPT_AT,
	ACCEPTED_RED_AT,
	CORRUPT_LEDGER_TEXT,
	EXCLUDING_BASE_FILE_CONFIG,
	EXCLUDING_NEW_FILE_CONFIG,
	GREEN_AT,
	LEFT_CHANGE_PREFIX,
	LEFT_CHANGE_ROUTES,
	NEW_ACCEPT_REASON,
	NEW_ACCEPTED_LABEL,
	NEW_FILE,
	RENAMED_NEW_FILE,
} from './left-change-lot.constants.ts'
import { lotCommand } from './lot-command.ts'
import { BASE_C_CALL, LOT_C_CALL, REFUSED_PREFIX } from './orphaned-reds-lot.constants.ts'
import {
	A4B_CALL,
	A4_CALL,
	A4_RED_AT,
	RETIRE_BUGGY,
	RETIRE_FIXED,
	RETIRE_FILE,
	RETIRE_PRODUCTION,
	SUM_CALL,
} from './retire-lot.constants.ts'
import { fixProduction, retireTestOf } from './retire-lot.ts'
import { writeFiles } from './scratch-repository.ts'

import type { LeftChangeRefusal } from './left-change-lot.types.ts'
import type { StrandedLot } from './retire-lot.types.ts'

/** The new test file `NEW_FILE` holding `calls`, over the base's one case. */
function lotOf(params: {
	base: string[]
	lot: Record<string, string>
	projects?: boolean
}): Promise<StrandedLot> {
	return rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf(params.base),
			...(params.projects === true && { [VITEST_CONFIG_FILE]: TWO_PROJECTS_CONFIG }),
		},
		source: { canned: true },
		rebuilt: params.lot,
		from: false,
	}).then((lot) => ({ lot, name: basename(lot.lotFolder) }))
}

/** A new test file with the red case A4 (red on the buggy production), then `tdd red`. `projects`: two vitest projects. */
export async function newFileRedLotOf(params: { projects?: boolean } = {}): Promise<StrandedLot> {
	const stranded = await lotOf({
		base: [SUM_CALL],
		lot: { [NEW_FILE]: retireTestOf([A4_CALL]) },
		...params,
	})
	await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: A4_RED_AT })
	return stranded
}

/** The new file deleted whole after its red (nothing else in the lot). */
export async function newFileDeletedLotOf(
	params: { projects?: boolean } = {},
): Promise<StrandedLot> {
	const stranded = await newFileRedLotOf(params)
	deleteFile({ stranded, file: NEW_FILE })
	return stranded
}

/** The new file's red, the production made right, `tdd green`, then the file deleted. */
export async function newFileGreenThenDeletedLotOf(): Promise<StrandedLot> {
	const stranded = await newFileRedLotOf()
	fixProduction({ stranded })
	await tddIn({ cwd: stranded.lot.worktree, argv: ['green'], now: GREEN_AT })
	deleteFile({ stranded, file: NEW_FILE })
	return stranded
}

/**
 * The new file holds A4 (red) and A4b (passes on the base): `tdd red` refuses A4b, a person accepts it, `tdd red`
 * records both; then the file is deleted.
 */
export async function newFileAcceptedThenDeletedLotOf(): Promise<StrandedLot> {
	const stranded = await lotOf({
		base: [SUM_CALL],
		lot: { [NEW_FILE]: retireTestOf([A4_CALL, A4B_CALL]) },
	})
	const { worktree } = stranded.lot
	await tddIn({ cwd: worktree, argv: ['red'], now: A4_RED_AT })
	await lotCommand({
		cwd: worktree,
		argv: ['accept', NEW_ACCEPTED_LABEL, NEW_ACCEPT_REASON],
		now: ACCEPT_AT,
	})
	await tddIn({ cwd: worktree, argv: ['red'], now: ACCEPTED_RED_AT })
	deleteFile({ stranded, file: NEW_FILE })
	return stranded
}

/** A base file changed (A4 added), red, then restored byte for byte to the base's text. */
export async function restoredLotOf(): Promise<StrandedLot> {
	const stranded = await lotOf({
		base: [SUM_CALL],
		lot: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]) },
	})
	await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: A4_RED_AT })
	writeFiles({ root: stranded.lot.worktree, files: { [RETIRE_FILE]: retireTestOf([SUM_CALL]) } })
	return stranded
}

/** The base file's case C edited to a failing body (red), then the base file deleted whole. */
export async function baseFileDeletedLotOf(): Promise<StrandedLot> {
	const stranded = await lotOf({
		base: [SUM_CALL, BASE_C_CALL],
		lot: { [RETIRE_FILE]: retireTestOf([SUM_CALL, LOT_C_CALL]) },
	})
	await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: A4_RED_AT })
	deleteFile({ stranded, file: RETIRE_FILE })
	return stranded
}

/** The new file's red, the file then renamed with plain `mv` (git sees a deletion and a new file), no `lot moved` entry. */
export async function newFileRenamedLotOf(): Promise<StrandedLot> {
	const stranded = await newFileRedLotOf()
	const { worktree } = stranded.lot
	renameSync(join(worktree, NEW_FILE), join(worktree, RENAMED_NEW_FILE))
	return stranded
}

/** The new file's red, then the package's vitest config changed so its globs no longer match the file (still present). */
export async function newFileGlobbedOutLotOf(): Promise<StrandedLot> {
	const stranded = await newFileRedLotOf()
	writeFiles({
		root: stranded.lot.worktree,
		files: { [VITEST_CONFIG_FILE]: EXCLUDING_NEW_FILE_CONFIG },
	})
	return stranded
}

/** A base file changed (A4 added), red, then the package's vitest config changed so its globs no longer match it (still present). */
export async function baseFileGlobbedOutLotOf(): Promise<StrandedLot> {
	const stranded = await lotOf({
		base: [SUM_CALL],
		lot: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]) },
	})
	await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: A4_RED_AT })
	writeFiles({
		root: stranded.lot.worktree,
		files: { [VITEST_CONFIG_FILE]: EXCLUDING_BASE_FILE_CONFIG },
	})
	return stranded
}

/** The new file deleted after its red, and another test file of the change changed beside it (a case with no red yet). */
export async function newFileDeletedBesideChangedFileLotOf(): Promise<StrandedLot> {
	const stranded = await newFileDeletedLotOf()
	writeFiles({
		root: stranded.lot.worktree,
		files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, BASE_C_CALL]) },
	})
	return stranded
}

/** `file` of the lot's worktree deleted with plain `rm`. */
export function deleteFile(params: { stranded: StrandedLot; file: string }): void {
	rmSync(join(params.stranded.lot.worktree, params.file))
}

/** What a refused line of a left-change red shows: its case, the text's stable start, and both routes named. */
export function leftChangeRefusalsOf(lines: readonly string[]): LeftChangeRefusal[] {
	return lines
		.filter((line) => line.startsWith(REFUSED_PREFIX))
		.map((line) => {
			const [label = '', detail = ''] = line.slice(REFUSED_PREFIX.length).split('  ')
			return {
				label,
				stablePrefix: detail.startsWith(LEFT_CHANGE_PREFIX),
				routes: LEFT_CHANGE_ROUTES.every((route) => detail.includes(route)),
			}
		})
}

/** The same shape for the refusals a row expects: each `label` refused with the stable text and both routes. */
export function expectedRefusalsOf(labels: string[]): LeftChangeRefusal[] {
	return labels.map((label) => ({ label, stablePrefix: true, routes: true }))
}

/** The new file's red, then the ledger file overwritten with text that is not a ledger (the file still changed). */
export async function unreadableLedgerLotOf(): Promise<StrandedLot> {
	const stranded = await newFileRedLotOf()
	writeFileSync(ledgerPath(stranded.lot.worktree), CORRUPT_LEDGER_TEXT)
	return stranded
}

/** The new file's red, the file deleted, then written again with the same text (present again, nothing else changed). */
export async function newFileDeletedThenRecreatedLotOf(): Promise<StrandedLot> {
	const stranded = await newFileRedLotOf()
	deleteFile({ stranded, file: NEW_FILE })
	writeFiles({ root: stranded.lot.worktree, files: { [NEW_FILE]: retireTestOf([A4_CALL]) } })
	return stranded
}

/** A lot started fresh (no `--from`) in a repository whose earlier lot ran a red and a green: its worktree has run nothing. */
export function freshLotAfterRedAndGreenOf(): Promise<StrandedLot> {
	return rebuiltLot({
		committed: { [RETIRE_PRODUCTION]: RETIRE_BUGGY, [RETIRE_FILE]: retireTestOf([SUM_CALL]) },
		source: {
			red: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]) },
			green: { [RETIRE_PRODUCTION]: RETIRE_FIXED },
		},
		rebuilt: {},
		from: false,
	}).then((lot) => ({ lot, name: basename(lot.lotFolder) }))
}
