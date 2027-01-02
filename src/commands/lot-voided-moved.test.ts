/**
 * A case moved after its red (`lot moved`, its describe renamed) and then voided: `tdd red` carries no red back to it, nor past it to a
 * later name; a red taken after the void moves on; the earlier name's red stays owed until a person retires it.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { lotCommand } from '../../test/lot-command.ts'
import {
	A4_CALL,
	A4_LABEL,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_FIXED,
	RETIRE_PRODUCTION,
	RETIRE_REASON,
	SUM_CALL,
} from '../../test/retire-lot.constants.ts'
import { retireTestOf, retireWordsOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { personAcceptIn } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	MOVED_B_AGAIN_AT,
	MOVED_B_LABEL,
	MOVED_B_OWN_RED_AT,
	MOVED_B_RED_AT,
	MOVED_B_DESCRIBE,
	MOVED_C_LABEL,
	MOVED_C_RED_AT,
	MOVED_C_DESCRIBE,
	MOVED_ENTRY_REASON,
	MOVED_GONE_AT,
	MOVED_GREEN_AT,
	MOVED_LAST_GREEN_AT,
	VOIDED_ACCEPT_REASON,
} from '../../test/voided-lot.constants.ts'
import { retireAs, voidedLotOf } from '../../test/voided-lot.ts'
import { linesOf } from '../lib/print/print.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'
import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The test file holding the sum case and A4, unchanged, under `describe(title)`. */
function moveUnder(params: { stranded: StrandedLot; title: string }): void {
	const moved = [`describe('${params.title}', () => {`, A4_CALL, '})', ''].join('\n')
	writeFiles({
		root: params.stranded.lot.worktree,
		files: { [RETIRE_FILE]: `${retireTestOf([SUM_CALL])}${moved}` },
	})
}

/** The worktree's production: A4 fails on the buggy one and passes on the fixed one. */
function produce(params: { stranded: StrandedLot; production: string }): void {
	writeFiles({
		root: params.stranded.lot.worktree,
		files: { [RETIRE_PRODUCTION]: params.production },
	})
}

/** `lot moved <from> <to>` in the worktree; it must succeed. */
async function move(params: { stranded: StrandedLot; from: string; to: string }): Promise<void> {
	const result = await lotCommand({
		cwd: params.stranded.lot.worktree,
		argv: ['moved', params.from, params.to, MOVED_ENTRY_REASON],
		now: MOVED_B_RED_AT,
	})
	if (result.exitCode !== 0) throw new Error(`lot moved failed: ${result.output}`)
}

/** `tdd red` in the worktree at `now`. */
async function red(params: { stranded: StrandedLot; now: Date }): Promise<void> {
	await tddIn({ cwd: params.stranded.lot.worktree, argv: ['red'], now: params.now })
}

/** A4 red, then the production put right, A4 moved to B: `tdd red` carries its red to B. */
async function carriedToB(): Promise<StrandedLot> {
	const stranded = await voidedLotOf()
	produce({ stranded, production: RETIRE_FIXED })
	moveUnder({ stranded, title: MOVED_B_DESCRIBE })
	await move({ stranded, from: A4_LABEL, to: MOVED_B_LABEL })
	await red({ stranded, now: MOVED_B_RED_AT })
	return stranded
}

/** B's carried red voided by a person. */
async function voidedB(): Promise<StrandedLot> {
	const stranded = await carriedToB()
	const voided = await retireAs({
		retireVerb: 'voided',
		cwd: stranded.lot.start.repository,
		words: retireWordsOf({ stranded, testCase: MOVED_B_LABEL }),
	})
	if (voided.exitCode !== 0) throw new Error(`lot voided failed: ${voided.output}`)
	return stranded
}

/** The receipts of the case `label`, oldest first, from the `from`th on. */
function receiptsFrom(params: {
	stranded: StrandedLot
	label: string
	from?: number
}): TddReceipt[] {
	const ledger = readLedger(params.stranded.lot.worktree)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries
		.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
		.filter((receipt) => `${receipt.file}::${receipt.name}` === params.label)
		.slice(params.from ?? 0)
}

/** Each receipt's kind, and whether it says it was moved here. */
function shapesOf(receipts: TddReceipt[]): string[] {
	return receipts.map((receipt) =>
		(receipt.flags ?? []).includes('moved') ? `${receipt.kind} moved` : receipt.kind,
	)
}

describe('tdd red over a moved case', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('a red carried to a moved case, no void → carried, and carried on by the next move', async () => {
		const stranded = await carriedToB()
		moveUnder({ stranded, title: MOVED_C_DESCRIBE })
		await move({ stranded, from: MOVED_B_LABEL, to: MOVED_C_LABEL })

		await red({ stranded, now: MOVED_C_RED_AT })

		expect({
			second: shapesOf(receiptsFrom({ stranded, label: MOVED_B_LABEL })),
			third: shapesOf(receiptsFrom({ stranded, label: MOVED_C_LABEL })),
		}).toEqual({ second: ['red moved'], third: ['red moved'] })
	})

	it('the moved case voided → tdd red carries no red back to it and refuses it', async () => {
		const stranded = await voidedB()
		const before = receiptsFrom({ stranded, label: MOVED_B_LABEL }).length

		await red({ stranded, now: MOVED_B_AGAIN_AT })

		expect(shapesOf(receiptsFrom({ stranded, label: MOVED_B_LABEL, from: before }))).toEqual([
			'refused',
		])
	})

	it('the voided case moved on → no red carried there either, from it or from behind it', async () => {
		const stranded = await voidedB()
		moveUnder({ stranded, title: MOVED_C_DESCRIBE })
		await move({ stranded, from: MOVED_B_LABEL, to: MOVED_C_LABEL })

		await red({ stranded, now: MOVED_C_RED_AT })

		expect(shapesOf(receiptsFrom({ stranded, label: MOVED_C_LABEL }))).toEqual(['refused'])
	})

	it('a red taken on the voided case after its void, then moved → carried', async () => {
		const stranded = await voidedB()
		produce({ stranded, production: RETIRE_BUGGY })
		await red({ stranded, now: MOVED_B_OWN_RED_AT })
		produce({ stranded, production: RETIRE_FIXED })
		moveUnder({ stranded, title: MOVED_C_DESCRIBE })
		await move({ stranded, from: MOVED_B_LABEL, to: MOVED_C_LABEL })

		await red({ stranded, now: MOVED_C_RED_AT })

		expect(shapesOf(receiptsFrom({ stranded, label: MOVED_C_LABEL }))).toEqual(['red moved'])
	})

	it('the voided case accepted → tdd green owes the earlier name and prints lot gone for it; a person runs that line and it is owed no more', async () => {
		const stranded = await voidedB()
		const accepted = await personAcceptIn({
			lot: stranded.lot,
			testCase: MOVED_B_LABEL,
			reason: VOIDED_ACCEPT_REASON,
			now: MOVED_B_AGAIN_AT,
		})
		await red({ stranded, now: MOVED_B_AGAIN_AT })
		const owed = await tddIn({
			cwd: stranded.lot.worktree,
			argv: ['green'],
			now: MOVED_GREEN_AT,
		})
		const route = 'lot gone <case> <reason> --by <person> --lot <lot>'
		const gone = await retireAs({
			retireVerb: 'gone',
			cwd: stranded.lot.start.repository,
			words: [A4_LABEL, RETIRE_REASON, '--by', 'a-person', '--lot', stranded.name],
			now: MOVED_GONE_AT,
		})
		const settled = await tddIn({
			cwd: stranded.lot.worktree,
			argv: ['green'],
			now: MOVED_LAST_GREEN_AT,
		})

		expect({
			accepted,
			owed: [
				owed.exitCode,
				linesOf(owed.output).filter((line) => line.includes(A4_LABEL) && line.includes(route))
					.length,
			],
			gone: gone.exitCode,
			settled: settled.exitCode,
		}).toEqual({ accepted: 0, owed: [1, 1], gone: 0, settled: 0 })
	})
})
