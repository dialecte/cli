import { readPackageJson } from '../src/lib/package-json.ts'
import { checkTddReceipts } from '../src/lib/tdd/check-tdd-receipts.ts'
import { readLedger } from '../src/lib/tdd/tdd-files.ts'
import { tddIn } from './carry-tdd-workspace.ts'
/**
 * The runs of design RDB-1a step 2's rows: `tdd red` and `tdd green` each dated at its own time (a red run's `at`
 * is what tells a sibling's freeze from the red's own), the lot of two cases, and the readers of its ledger and gate.
 */
import { TDD_NOW } from './carry-workspace.constants.ts'
import { filled } from './red-b-lot-lines.ts'
import { HELPER_FILE } from './red-b-lot.constants.ts'
import { redBLotAt, redBLotRevised } from './red-b-lot.ts'
import {
	FROZEN_SUMMARY,
	HELPER_EDITED,
	HELPER_TOTAL_FIVE,
	RUN_STEP_MS,
	SUM_PLUS_ONE,
	TWO_CASE_FILE,
} from './red-b-outdated.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import { REVISED_IN_STATION_AT } from './tdd-store-lot-package.constants.ts'
import { lotVerbIn } from './tdd-store-lot-package.ts'

import type { TddFreeze } from '../src/lib/tdd/tdd.types.ts'
import type { RedBLot } from './red-b-lot.types.ts'

/** The time of the `step`-th run after the lot's red (step 1 is a day later). */
export function runTimeOf(step: number): Date {
	return new Date(TDD_NOW.getTime() + step * RUN_STEP_MS)
}

/** `tdd red` (with `extra` arguments) in the lot's worktree, as the run of the `step`-th day after the red. */
export function redAtStep(params: { root: string; step: number; extra?: string[] }) {
	return tddIn({
		cwd: params.root,
		argv: ['red', ...(params.extra ?? [])],
		now: runTimeOf(params.step),
	})
}

/** `tdd green` in the lot's worktree, as the run of the `step`-th day after the red. */
export function greenAtStep(params: { root: string; step: number }) {
	return tddIn({ cwd: params.root, argv: ['green'], now: runTimeOf(params.step) })
}

/** The summary line of a red run: `red` reds, `refused` refusals, and the files it froze. */
export function frozenSummaryOf(params: { red: number; refused: number; files: string[] }): string {
	return filled(FROZEN_SUMMARY, {
		red: String(params.red),
		refused: String(params.refused),
		files: params.files.join(', '),
	})
}

/** The summary line of the output. */
export function summaryLineOf(output: string): string | undefined {
	return output.split('\n').find((line) => line.startsWith('tdd red:'))
}

/**
 * The lot of two cases in one file, the helper declared revised (its entry), the case that fails on the base and the
 * one that passes there: both are red at the lot's first run and both pass at head after the helper is corrected.
 */
export async function twoCaseLotRevised(): Promise<RedBLot> {
	return await redBLotRevised({
		parts: { phase: 3, files: [TWO_CASE_FILE] },
		entries: [HELPER_FILE],
	})
}

/** `lot revised --remove <entry>` in the lot's worktree (the test-writer station its entry was written in still runs). */
export async function removeRevision(params: { root: string; entry: string }): Promise<void> {
	await lotVerbIn({
		root: params.root,
		argv: ['revised', '--remove', params.entry],
		now: REVISED_IN_STATION_AT,
	})
}

/** The newest freeze of the worktree's ledger; undefined when it holds none. */
export function lastFreezeOf(root: string): TddFreeze | undefined {
	const ledger = readLedger(root)
	if ('failure' in ledger) return undefined
	return ledger.entries.filter((entry): entry is TddFreeze => entry.kind === 'freeze').at(-1)
}

/** The lines of the gate's tdd step that report an unused `revised` entry. */
export async function unusedRevisedLinesOf(root: string): Promise<string[]> {
	const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })
	return [...(check.details ?? []), ...(check.lines ?? [])].filter((line) =>
		line.startsWith('unused revised entry'),
	)
}

/**
 * J10's lot: the case is red, then green (production returns `a + b + 1`, the helper holds 4), then red again (the
 * helper now holds 5 and the case fails at head, production unchanged), and then passes again with its helper
 * rewritten back to a total of 4. Nothing is declared yet.
 */
export async function redGreenRedThenHelperEdited(): Promise<RedBLot> {
	const lot = await redBLotAt({ phase: 2, sumAtPhase2: SUM_PLUS_ONE })
	await greenAtStep({ root: lot.root, step: 1 })
	writeFiles({ root: lot.root, files: { [HELPER_FILE]: HELPER_TOTAL_FIVE } })
	await redAtStep({ root: lot.root, step: 2 })
	writeFiles({ root: lot.root, files: { [HELPER_FILE]: HELPER_EDITED } })
	return lot
}
