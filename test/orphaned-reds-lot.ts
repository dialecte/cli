/**
 * The lots and reads of the orphaned-reds rows: a red whose case left its file, read by the gate's tdd step, the hook,
 * `tdd status` and `tdd green`. Real verbs only; the expected lines are built here from constants (never from the
 * builder the step adds, which a base red run does not hold).
 */
import { basename } from 'node:path'

import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { readPackageJson } from '../src/lib/package-json.ts'
import { linesOf } from '../src/lib/print/print.ts'
import { checkTddReceipts } from '../src/lib/tdd/check-tdd-receipts.ts'
import { GREEN_BALANCE_DETAILS } from '../src/lib/tdd/green-books.constants.ts'
import { ORPHANED_REDS_REASON } from '../src/lib/tdd/orphaned-reds.constants.ts'
import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { lotCommand } from './lot-command.ts'
import {
	A4_DROPPED_AT,
	A4_RENAMED_CALL,
	A4_RENAMED_LABEL,
	BASE_C_CALL,
	C_DROPPED_AT,
	LOT_C_CALL,
	MOVED_AT,
	MOVED_REASON,
	REFUSED_PREFIX,
	RENAMED_GREEN_AT,
	RENAMED_RED_AT,
} from './orphaned-reds-lot.constants.ts'
import {
	A4_CALL,
	A4_LABEL,
	A4_RED_AT,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_PRODUCTION,
	SUM_CALL,
} from './retire-lot.constants.ts'
import { dropA4, fixProduction, retireTestOf } from './retire-lot.ts'
import { writeFiles } from './scratch-repository.ts'

import type { PrintedText } from '../src/lib/print/print.types.ts'
import type { GateStepRead } from './orphaned-reds-lot.types.ts'
import type { StrandedLot } from './retire-lot.types.ts'

/** The `refused  <label>  <detail>` line, built from the constants. */
export function refusedLineOf(params: { label: string; detail: string }): string {
	return `${REFUSED_PREFIX}${params.label}  ${params.detail}`
}

/** The gate's reason segment for `count` orphaned reds. */
export function orphanedReasonOf(count: number): string {
	return fillMessage({ template: ORPHANED_REDS_REASON, values: { count: String(count) } })
}

/** The lines of `lines` that are `refused` lines. */
export function refusedLinesOf(lines: readonly string[]): string[] {
	return lines.filter((line) => line.startsWith(REFUSED_PREFIX))
}

/** The refused lines of a command's printed output that name the case `label`. */
export function refusedOfCase(params: { output: PrintedText; label: string }): string[] {
	return refusedLinesOf(linesOf(params.output)).filter((line) =>
		line.startsWith(`${REFUSED_PREFIX}${params.label}  `),
	)
}

/** The gate's tdd step as it reads the lot's worktree. */
export async function gateStepOf(params: { root: string }): Promise<GateStepRead> {
	const check = await checkTddReceipts({
		root: params.root,
		packageJson: readPackageJson(params.root),
		measureLot: true,
	})
	return {
		status: check.status,
		reason: 'reason' in check ? check.reason : undefined,
		lines: [...(check.lines ?? []), ...(check.details ?? [])],
	}
}

/**
 * A4 red on the buggy production in F beside the base's case, the lot's file then holding only the base's case: the
 * red case left its file (not renamed, not accepted). `twoProjects` and breaking the file stay with the callers.
 */
export async function redInF(): Promise<StrandedLot> {
	const lot = await rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL]),
		},
		source: { canned: true },
		rebuilt: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]) },
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	return { lot, name: basename(lot.lotFolder) }
}

/** A4 renamed (its body kept) and a `lot moved` entry, then `tdd red` carries its red. */
export async function movedLotOf(): Promise<StrandedLot> {
	const stranded = await redInF()
	const { lot } = stranded
	writeFiles({
		root: lot.worktree,
		files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_RENAMED_CALL]) },
	})
	await lotCommand({
		cwd: lot.worktree,
		argv: ['moved', A4_LABEL, A4_RENAMED_LABEL, MOVED_REASON],
		now: MOVED_AT,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: RENAMED_RED_AT })
	return stranded
}

/** The moved lot with the production made right and `tdd green` run: the renamed case carries A4's red to a green. */
export async function movedGreenLotOf(): Promise<StrandedLot> {
	const stranded = await movedLotOf()
	fixProduction({ stranded })
	await tddIn({ cwd: stranded.lot.worktree, argv: ['green'], now: RENAMED_GREEN_AT })
	return stranded
}

/** The base's case C (a body passing on the buggy production) edited in the lot to a failing body: red, with F still holding it. */
export async function baseCaseRedLotOf(): Promise<StrandedLot> {
	const lot = await rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL, BASE_C_CALL]),
		},
		source: { canned: true },
		rebuilt: { [RETIRE_FILE]: retireTestOf([SUM_CALL, LOT_C_CALL]) },
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	return { lot, name: basename(lot.lotFolder) }
}

/** C deleted from F (F keeps the base's other case), then `tdd red` freezes the file as it is now. */
export async function dropBaseCase(params: { stranded: StrandedLot }): Promise<void> {
	const { lot } = params.stranded
	writeFiles({ root: lot.worktree, files: { [RETIRE_FILE]: retireTestOf([SUM_CALL]) } })
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: C_DROPPED_AT })
}

/** The refused line of the red `label` whose case left its file. */
export function leftFileLineOf(label: string): string {
	return refusedLineOf({ label, detail: GREEN_BALANCE_DETAILS['left-file'] })
}

/** A4 dropped from F again after its second red, then `tdd red` freezes F as it is now. */
export async function dropA4AndFreeze(params: { stranded: StrandedLot }): Promise<void> {
	dropA4({ stranded: params.stranded })
	await tddIn({ cwd: params.stranded.lot.worktree, argv: ['red'], now: A4_DROPPED_AT })
}
