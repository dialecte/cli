/**
 * The lot the retirement rows start from: A4 red on the buggy production (a test-first red), its call renamed A4b with
 * a body that passes on the base, A4b accepted, all through the real verbs (a lot's folders live as long as the test
 * that makes them, so a row builds its own). Imports no module the retirement adds (only `RETIREMENTS_FILE`, a constants
 * file the base red overlays): the verb is called only through `runLotCommand`, the store is read and written with
 * plain `fs`, so the helper also runs on the lot base.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { RETIREMENTS_FILE } from '../src/lib/store/retirements.constants.ts'
import { ledgerPath } from '../src/lib/tdd/tdd-files.ts'
import { LOT_FILE } from '../src/lib/worktree/worktree.constants.ts'
import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { lotCommand } from './lot-command.ts'
import {
	A4B_ACCEPT_AT,
	A4B_ACCEPTED_AT,
	A4B_CALL,
	A4B_LABEL,
	A4B_REFUSED_AT,
	A4_AGAIN_CALL,
	A4_AGAIN_RED_AT,
	A4_CALL,
	A4_LABEL,
	A4_RED_AT,
	ACCEPT_A4B_REASON,
	RETIRE_BUGGY,
	RETIRE_FIXED,
	RETIRE_FILE,
	RETIRE_PERSON,
	RETIRE_PRODUCTION,
	RETIRE_AT,
	RETIRE_REASON,
	SUM_CALL,
} from './retire-lot.constants.ts'
import { writeFiles } from './scratch-repository.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { LotState, StrandedLot } from './retire-lot.types.ts'

/** A test file of `describe('add')` holding the calls. */
export function retireTestOf(calls: string[]): string {
	return [
		"import { add } from './add.ts'",
		"import { afterEach, describe, expect, it, vi } from 'vitest'",
		"describe('add', () => {",
		...calls,
		'})',
		'',
	].join('\n')
}

/**
 * The stranded lot: A4 red on the buggy production at `A4_RED_AT`, then its call renamed A4b (a body that passes on
 * the base). With `accepted`, the verbs run on: `tdd red` refusing A4b as passing on the base, the lane's `lot accept`
 * of it, `tdd red` recording the acceptance; without, the file only holds A4b (a run the row does not need).
 */
export async function strandedLotOf(params: {
	accepted: boolean
	/** The production of the lot base: `buggy` (A4 fails on it too, the default) or `fixed` (A4 passes on it). */
	base?: 'buggy' | 'fixed'
}): Promise<StrandedLot> {
	const lot = await rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: params.base === 'fixed' ? RETIRE_FIXED : RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL]),
		},
		source: { canned: true },
		rebuilt: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]),
		},
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	writeFiles({ root: lot.worktree, files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4B_CALL]) } })
	if (params.accepted) {
		await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4B_REFUSED_AT })
		await lotCommand({
			cwd: lot.worktree,
			argv: ['accept', A4B_LABEL, ACCEPT_A4B_REASON],
			now: A4B_ACCEPT_AT,
		})
		await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4B_ACCEPTED_AT })
	}
	return { lot, name: basename(lot.lotFolder) }
}

/** The words after `gone` of a retirement: the case, the reason, `--by` and `--lot`; each part can be left out. */
export function retireWordsOf(params: {
	testCase?: string
	reason?: string
	by?: string | false
	lot?: string | false
	stranded: StrandedLot
}): string[] {
	const { stranded } = params
	const by = params.by ?? RETIRE_PERSON
	const lot = params.lot ?? stranded.name
	return [
		params.testCase ?? A4_LABEL,
		params.reason ?? RETIRE_REASON,
		...(by === false ? [] : ['--by', by]),
		...(lot === false ? [] : ['--lot', lot]),
	]
}

/** `lot gone <words>` from `cwd` at `now`, through the lot command's async entry; the result, whatever it answers. */
export function retire(params: {
	cwd: string
	words: string[]
	now?: Date
}): Promise<CommandResult> {
	return lotCommand({
		cwd: params.cwd,
		argv: ['gone', ...params.words],
		now: params.now ?? RETIRE_AT,
	})
}

/** The retirement of A4 the person signs from the main checkout, as a row's Given runs it. */
export function retireA4(params: { stranded: StrandedLot; now?: Date }): Promise<CommandResult> {
	const { stranded } = params
	return retire({
		cwd: stranded.lot.start.repository,
		words: retireWordsOf({ stranded }),
		...(params.now === undefined ? {} : { now: params.now }),
	})
}

/** The lines of the lot store's `retirements.jsonl`, parsed with plain `fs`; none when the file is absent. */
export function retirementLinesOf(params: { lotFolder: string }): Array<Record<string, unknown>> {
	const path = join(params.lotFolder, RETIREMENTS_FILE)
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/**
 * The line a person's retirement of the case `label` writes: the red's time and the cut are given (literal constants,
 * never read back from the ledger); A4's by default, whose only receipt is its red at `A4_RED_AT`. Plain data, no
 * module of the retirement.
 */
export function retirementLineOf(
	params: { label?: string; redAt?: Date; through?: Date; at?: Date } = {},
): Record<string, unknown> {
	return {
		kind: 'retired',
		package: '',
		case: params.label ?? A4_LABEL,
		redAt: (params.redAt ?? A4_RED_AT).toISOString(),
		through: (params.through ?? params.redAt ?? A4_RED_AT).toISOString(),
		reason: RETIRE_REASON,
		by: RETIRE_PERSON,
		at: (params.at ?? RETIRE_AT).toISOString(),
	}
}

/** Appends that line to the lot store with plain `fs`: a retirement the verb is not asked to make. */
export function retireByHand(params: {
	stranded: StrandedLot
	label?: string
	redAt?: Date
	through?: Date
	at?: Date
}): void {
	appendFileSync(
		join(params.stranded.lot.lotFolder, RETIREMENTS_FILE),
		`${JSON.stringify(retirementLineOf(params))}\n`,
	)
}

/** What a refused verb must leave as it found it. */
export function stateOf(params: { stranded: StrandedLot }): LotState {
	const { lot } = params.stranded
	const ledger = ledgerPath(lot.worktree)
	const lotFile = join(lot.worktree, LOT_FILE)
	return {
		retirements: retirementLinesOf({ lotFolder: lot.lotFolder }),
		ledger: existsSync(ledger) ? readFileSync(ledger, 'utf8') : undefined,
		lotFile: existsSync(lotFile) ? readFileSync(lotFile, 'utf8') : undefined,
		testFile: readFileSync(join(lot.worktree, RETIRE_FILE), 'utf8'),
	}
}

/** A4 in its file again: under its old name with its first body (`sameBody`, the red's) or another, with A4b beside it. */
export function restoreA4File(params: { stranded: StrandedLot; sameBody?: boolean }): void {
	writeFiles({
		root: params.stranded.lot.worktree,
		files: {
			[RETIRE_FILE]: retireTestOf([
				SUM_CALL,
				params.sameBody === true ? A4_CALL : A4_AGAIN_CALL,
				A4B_CALL,
			]),
		},
	})
}

/** `restoreA4File`, then `tdd red` at `A4_AGAIN_RED_AT`: a new verdict of A4 after any cut. */
export async function putBackA4(params: {
	stranded: StrandedLot
	sameBody?: boolean
}): Promise<void> {
	restoreA4File(params)
	await tddIn({ cwd: params.stranded.lot.worktree, argv: ['red'], now: A4_AGAIN_RED_AT })
}

/** The worktree's production made right: A4 passes in it (and on a base that is `fixed` already). */
export function fixProduction(params: { stranded: StrandedLot }): void {
	writeFiles({
		root: params.stranded.lot.worktree,
		files: { [RETIRE_PRODUCTION]: RETIRE_FIXED },
	})
}

/**
 * A receipt of A4 later than its red, written by hand into the ledger BEFORE the red's entry (so the entry order is
 * not the time order): a green of the red's own shape at `at`.
 */
export function addEarlierEntryLaterReceipt(params: { stranded: StrandedLot; at: Date }): void {
	const path = ledgerPath(params.stranded.lot.worktree)
	const ledger = JSON.parse(readFileSync(path, 'utf8')) as {
		entries: Array<{ kind: string; file?: string; name?: string; at: string; message?: string }>
	}
	const index = ledger.entries.findIndex(
		(entry) => entry.kind === 'red' && `${entry.file}::${entry.name}` === A4_LABEL,
	)
	const { message, ...red } = ledger.entries[index]
	void message
	ledger.entries.splice(index, 0, { ...red, kind: 'green', at: params.at.toISOString() })
	writeFileSync(path, `${JSON.stringify(ledger, null, '\t')}\n`)
}

/** The file as the stranded lot left it: A4 gone, A4b in its place. */
export function dropA4(params: { stranded: StrandedLot }): void {
	writeFiles({
		root: params.stranded.lot.worktree,
		files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4B_CALL]) },
	})
}

/** The same label held by two projects: A4's receipts rewritten once per project, none without one. */
export function runByProjects(params: { stranded: StrandedLot; projects: string[] }): void {
	const path = ledgerPath(params.stranded.lot.worktree)
	const ledger = JSON.parse(readFileSync(path, 'utf8')) as {
		entries: Array<{ file?: string; name?: string; project?: string }>
	}
	function ofCase(entry: { file?: string; name?: string }): boolean {
		return `${entry.file}::${entry.name}` === A4_LABEL
	}
	ledger.entries = ledger.entries.flatMap((entry) =>
		ofCase(entry) ? params.projects.map((project) => ({ ...entry, project })) : [entry],
	)
	writeFileSync(path, `${JSON.stringify(ledger, null, '\t')}\n`)
}
