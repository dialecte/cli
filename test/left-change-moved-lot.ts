import { readLedger } from '../src/lib/tdd/tdd-files.ts'
/**
 * The lots of the moved-entry rows: a `lot moved` entry over a red-receipted case or file, with its target never
 * carried, deleted, or holding a red of its own. Real verbs only (`lot start`, `tdd red`, `tdd green`, `lot moved`).
 */
import { MOVED_ENTRY_NOT_NEEDED } from '../src/lib/tdd/tdd.constants.ts'
import { tddIn } from './carry-tdd-workspace.ts'
import { NEW_FILE, NEW_LABEL } from './left-change-lot.constants.ts'
import { deleteFile, newFileRedLotOf } from './left-change-lot.ts'
import {
	A4_RENAMED_CHANGED_CALL,
	MOVED_AFTER_RED_AT,
	MOVED_FILE_REASON,
	MOVED_PAIR_FILE,
	MOVED_TO_FILE,
	MOVED_TO_LABEL,
	SUPERSEDED_HEAD,
	UNUSED_MOVED_NOTE,
} from './left-change-moved-lot.constants.ts'
import { lotCommand } from './lot-command.ts'
import {
	A4_RENAMED_CALL,
	A4_RENAMED_LABEL,
	MOVED_AT,
	MOVED_REASON,
	RENAMED_GREEN_AT,
	RENAMED_RED_AT,
	REFUSED_PREFIX,
} from './orphaned-reds-lot.constants.ts'
import { redInF } from './orphaned-reds-lot.ts'
import { A4_AGAIN_CALL, A4_CALL, A4_LABEL, RETIRE_FILE, SUM_CALL } from './retire-lot.constants.ts'
import { fixProduction, retireTestOf } from './retire-lot.ts'
import { git, writeFiles } from './scratch-repository.ts'

import type { StrandedLot } from './retire-lot.types.ts'

/** `lot moved <from> <to> <reason>` in the lot's worktree at `at`. */
export async function recordMoved(params: {
	stranded: StrandedLot
	from: string
	to: string
	reason: string
	at: Date
}): Promise<void> {
	const result = await lotCommand({
		cwd: params.stranded.lot.worktree,
		argv: ['moved', params.from, params.to, params.reason],
		now: params.at,
	})
	if (result.exitCode !== 0) throw new Error(`lot moved refused: ${result.output}`)
}

/** `RETIRE_FILE` rewritten to the base's case and `calls`. */
function writeCases(params: { stranded: StrandedLot; calls: string[] }): void {
	writeFiles({
		root: params.stranded.lot.worktree,
		files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, ...params.calls]) },
	})
}

/**
 * A4 red in `NEW_FILE`; its case moves, under its title, to `MOVED_TO_FILE`, `lot moved` names the case and `tdd red` carries
 * the red there; then `MOVED_TO_FILE` is deleted.
 */
export async function movedFileTargetDeletedLotOf(): Promise<StrandedLot> {
	const stranded = await movedFileCarriedLotOf()
	deleteFile({ stranded, file: MOVED_TO_FILE })
	return stranded
}

/** A4 red in `NEW_FILE`; its case moves, under its title, to `MOVED_TO_FILE`, `lot moved` names the case and `tdd red` carries the red there. */
export async function movedFileCarriedLotOf(): Promise<StrandedLot> {
	const stranded = await newFileRedLotOf()
	writeFiles({
		root: stranded.lot.worktree,
		files: { [MOVED_TO_FILE]: retireTestOf([A4_CALL]) },
	})
	deleteFile({ stranded, file: NEW_FILE })
	await recordMoved({
		stranded,
		from: NEW_LABEL,
		to: MOVED_TO_LABEL,
		reason: MOVED_REASON,
		at: MOVED_AT,
	})
	// a red is carried to a case that passes now: the production is made right first
	fixProduction({ stranded })
	const red = await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: RENAMED_RED_AT })
	requireCarriedRedOf({ stranded, exitCode: red.exitCode, file: MOVED_TO_FILE })
	return stranded
}

/**
 * A fixture check, not a row: the `tdd red` that follows `lot moved` exited 0 and the ledger holds a red receipt of
 * `file` flagged `moved` (the carry the row's deleted target stands for); else it throws.
 */
function requireCarriedRedOf(params: {
	stranded: StrandedLot
	exitCode: number
	file: string
}): void {
	const ledger = readLedger(params.stranded.lot.worktree)
	const carried =
		'entries' in ledger &&
		ledger.entries.some(
			(entry) =>
				entry.kind === 'red' &&
				entry.file === params.file &&
				entry.flags?.includes('moved') === true,
		)
	if (params.exitCode !== 0 || !carried)
		throw new Error(
			`fixture: tdd red exited ${params.exitCode} and left no moved-flagged red receipt of ${params.file}`,
		)
}

/** A4 red in `NEW_FILE`; its name is recorded as moved to `MOVED_TO_FILE`, which the lot never holds. */
export async function movedFileTargetNeverWrittenLotOf(): Promise<StrandedLot> {
	const stranded = await newFileRedLotOf()
	deleteFile({ stranded, file: NEW_FILE })
	await recordMoved({
		stranded,
		from: NEW_FILE,
		to: MOVED_TO_FILE,
		reason: MOVED_FILE_REASON,
		at: MOVED_AT,
	})
	return stranded
}

/** A4 red, then renamed with a changed call, a `lot moved` entry recorded and `tdd red` never run again. */
export async function movedNeverCarriedLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	writeCases({ stranded, calls: [A4_RENAMED_CHANGED_CALL] })
	await recordMoved({
		stranded,
		from: A4_LABEL,
		to: A4_RENAMED_LABEL,
		reason: MOVED_REASON,
		at: MOVED_AT,
	})
	return stranded
}

/** A4 red; the renamed case earns its own red (no entry yet); then `lot moved` names the rename. */
export async function renamedOwnRedLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	writeCases({ stranded, calls: [A4_RENAMED_CALL] })
	await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: RENAMED_RED_AT })
	await recordMoved({
		stranded,
		from: A4_LABEL,
		to: A4_RENAMED_LABEL,
		reason: MOVED_REASON,
		at: MOVED_AFTER_RED_AT,
	})
	return stranded
}

/** `renamedOwnRedLotOf`, then the production made right and `tdd green`. */
export async function renamedOwnRedGreenLotOf(): Promise<StrandedLot> {
	const stranded = await renamedOwnRedLotOf()
	fixProduction({ stranded })
	await tddIn({ cwd: stranded.lot.worktree, argv: ['green'], now: RENAMED_GREEN_AT })
	return stranded
}

/** `renamedOwnRedLotOf`, then the renamed case's call changed after its red. */
export async function renamedOwnRedThenChangedLotOf(): Promise<StrandedLot> {
	const stranded = await renamedOwnRedLotOf()
	writeCases({ stranded, calls: [A4_RENAMED_CHANGED_CALL] })
	return stranded
}

/** The lines of a gate step that are the note of a moved entry carrying nothing. */
export function unusedMovedNotesOf(lines: readonly string[]): string[] {
	return lines.filter((line) => line.includes(UNUSED_MOVED_NOTE))
}

/** The detail of the `refused` line of the case `label`, none when it is not refused. */
export function refusalDetailsOf(params: { lines: readonly string[]; label: string }): string[] {
	const start = `${REFUSED_PREFIX}${params.label}  `
	return params.lines
		.filter((line) => line.startsWith(start))
		.map((line) => line.slice(start.length))
}

/** The lines that say a moved entry's source red retired through its target. */
export function supersededLinesOf(lines: readonly string[]): string[] {
	return lines.filter((line) => line.startsWith(SUPERSEDED_HEAD))
}

/** The `superseded` line a moved entry of `from` to `to` prints. */
export function supersededLineOf(params: { from: string; to: string }): string {
	return `${SUPERSEDED_HEAD}${params.from}  retired through ${params.to}`
}

/** `renamedOwnRedLotOf`, then its `lot moved` entry removed (the lane followed the gate's note). */
export async function renamedOwnRedEntryRemovedLotOf(): Promise<StrandedLot> {
	const stranded = await renamedOwnRedLotOf()
	const result = await lotCommand({
		cwd: stranded.lot.worktree,
		argv: ['moved', '--remove', A4_LABEL, A4_RENAMED_LABEL],
		now: MOVED_AFTER_RED_AT,
	})
	if (result.exitCode !== 0) throw new Error(`lot moved --remove refused: ${result.output}`)
	return stranded
}

/** `movedFileCarriedLotOf`, then the carried case's call changed in `MOVED_TO_FILE` (its title kept): the `moved` flag is stale. */
export async function movedFileCarriedThenChangedLotOf(): Promise<StrandedLot> {
	const stranded = await movedFileCarriedLotOf()
	writeFiles({
		root: stranded.lot.worktree,
		files: { [MOVED_TO_FILE]: retireTestOf([A4_AGAIN_CALL]) },
	})
	return stranded
}

/**
 * A4 red in `RETIRE_FILE`; the file is renamed with `git mv` to `MOVED_PAIR_FILE` (git pairs it), A4's call changed there
 * (its title kept), and `lot moved` names the file move: the red of the source is carried by nothing.
 */
export async function movedPairedInUseLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	git({ root: stranded.lot.worktree, args: ['mv', RETIRE_FILE, MOVED_PAIR_FILE] })
	writeFiles({
		root: stranded.lot.worktree,
		files: { [MOVED_PAIR_FILE]: retireTestOf([SUM_CALL, A4_AGAIN_CALL]) },
	})
	await recordMoved({
		stranded,
		from: RETIRE_FILE,
		to: MOVED_PAIR_FILE,
		reason: MOVED_FILE_REASON,
		at: MOVED_AT,
	})
	return stranded
}

/** The lines of a gate step that are the paired-move advice (`MOVED_ENTRY_NOT_NEEDED`: not needed, remove it). */
export function movedNotNeededLinesOf(lines: readonly string[]): string[] {
	const [, afterTo = ''] = MOVED_ENTRY_NOT_NEEDED.split('{to}')
	const [fixedText = ''] = afterTo.split('{remove}')
	return lines.filter((line) => line.includes(fixedText))
}
