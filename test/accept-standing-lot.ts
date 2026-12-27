/**
 * The lots the accept-standing rows run the real verbs in: each shape of an accept that does not count, built with
 * `tdd red`, `lot accept` and a test edit, never by writing store lines.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { runTdd } from '../src/commands/tdd.ts'
import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { readPackageJson } from '../src/lib/package-json.ts'
import { shellWord } from '../src/lib/shell-quote.ts'
import { LOT_LINK_SEGMENTS } from '../src/lib/store/store.constants.ts'
import { appendAcceptLine } from '../src/lib/tdd/accept-evidence.ts'
import {
	ACCEPT_LANE_ROUTE,
	ACCEPT_PERSON_ROUTE,
	ACCEPT_STANDING_NOTES,
} from '../src/lib/tdd/accept-standing.constants.ts'
import { caseLabel } from '../src/lib/tdd/case-id.ts'
import { checkTddReceipts } from '../src/lib/tdd/check-tdd-receipts.ts'
import { hashTestCode, ledgerPath, readLedger } from '../src/lib/tdd/tdd-files.ts'
import { readCaseHashes } from '../src/lib/tdd/tdd-state.ts'
import { LOT_FILE } from '../src/lib/worktree/worktree.constants.ts'
import { confirmedLineOf, ledgerOf, receiptOf } from './accept-standing-fixtures.ts'
import {
	LOT_ACCEPT_REASON,
	LOT_BUGGY,
	LOT_DONE,
	LOT_DOUBLE_CALL,
	LOT_DOUBLE_CASE,
	LOT_EDITED_DOUBLE_CALL,
	LOT_EDITED_NEGATIVE_CALL,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_NEGATIVE_CASE,
	LOT_PERSON,
	LOT_PRODUCTION,
	LOT_STUB,
	LOT_SUM_CALL,
} from './accept-standing-lot.constants.ts'
import { ADD_TEST, ADDS, HEALED_AT } from './base-rejudge-lot.constants.ts'
import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { TDD_NOW } from './carry-workspace.constants.ts'
import { entriesOf } from './identical-runs.ts'
import { lotCommand } from './lot-command.ts'
import {
	ORIGINAL_ASSERTION,
	PASSING_EDIT_ASSERTION,
	RETIRED_ACCEPT_REASON,
	RETIRED_FILE,
	RETIRED_GATE_CONFIG,
	RETIRED_LABEL,
	RETIRED_NOW,
	RETIRED_PRODUCTION,
	RETIRED_REVISION_REASON,
} from './revised-retired-accept.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import {
	acceptOnEvidence,
	createLotVitestPackage,
	reviseInStation,
} from './tdd-store-lot-package.ts'

import type { CaseStatusLine, TddEntry, TddReceipt } from '../src/lib/tdd/tdd.types.ts'
import type { RebuiltLot } from './carry-tdd-workspace.types.ts'

/** A test file of `describe('add')` holding the calls. */
export function addTestOf(calls: string[]): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		...calls,
		'})',
		'',
	].join('\n')
}

/** A real lot whose base holds the sum, done; its worktree adds the double case (passing on the base). */
export function existingBehaviourLot(): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: { [LOT_PRODUCTION]: LOT_DONE, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
		source: { canned: true },
		rebuilt: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_DOUBLE_CALL]) },
		from: false,
	})
}

/** A real lot whose new negative case passes on the fix and fails on the buggy base: written after the code. */
export function afterCodeLot(): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: { [LOT_PRODUCTION]: LOT_BUGGY, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
		source: { canned: true },
		rebuilt: {
			[LOT_PRODUCTION]: LOT_DONE,
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_NEGATIVE_CALL]),
		},
		from: false,
	})
}

/**
 * Case 1, accepted with its receipt not written: the double case passes on the base, `tdd red` refused it, `lot accept`
 * wrote its base evidence in the lot's own worktree, and no `tdd red` ran since.
 */
export async function receiptNotWrittenLot(): Promise<RebuiltLot> {
	const lot = await existingBehaviourLot()
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	await lotCommand({
		cwd: lot.worktree,
		argv: ['accept', LOT_DOUBLE_CASE, LOT_ACCEPT_REASON],
		now: TDD_NOW,
	})
	return lot
}

/**
 * V1 where a red could heal it: the double case accepted on the base verdict, then its test call edited (it still
 * passes on the base), no `tdd red` since.
 */
export async function otherVersionLot(): Promise<RebuiltLot> {
	const lot = await receiptNotWrittenLot()
	writeFiles({
		root: lot.worktree,
		files: {
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_EDITED_DOUBLE_CALL]),
		},
	})
	return lot
}

/**
 * V1 that fails on the base: the negative case, written after the code, accepted by a person from the main checkout,
 * then its test call edited (it fails on the buggy base too), no `tdd red` since.
 */
export async function otherVersionFailingOnBaseLot(): Promise<RebuiltLot> {
	const lot = await afterCodeLot()
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	await lotCommand({
		cwd: lot.start.repository,
		argv: [
			'accept',
			LOT_NEGATIVE_CASE,
			LOT_ACCEPT_REASON,
			'--by',
			LOT_PERSON,
			'--lot',
			basename(lot.lotFolder),
		],
		now: TDD_NOW,
	})
	writeFiles({
		root: lot.worktree,
		files: {
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_EDITED_NEGATIVE_CALL]),
		},
	})
	return lot
}

/** A lot with a counted accept: the double case accepted and `tdd red` wrote its `accepted` receipt. */
export async function acceptedLot(): Promise<RebuiltLot> {
	const lot = await receiptNotWrittenLot()
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	return lot
}

/** A lot whose double case a hand-written entry of the lot file names: the lot store holds no accept line for it. */
export async function handWrittenAcceptLot(): Promise<RebuiltLot> {
	const lot = await existingBehaviourLot()
	writeFiles({
		root: lot.worktree,
		files: {
			[LOT_FILE]: JSON.stringify({
				accept: [{ case: LOT_DOUBLE_CASE, reason: LOT_ACCEPT_REASON }],
			}),
		},
	})
	return lot
}

/**
 * A negative case its own red and green proved (a stub, then the fix), which a hand-written entry of the lot file
 * still names: the entry is stale, the case is judged by its receipts.
 */
export async function provenWithStaleEntryLot(): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: { [LOT_PRODUCTION]: LOT_BUGGY, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
		source: { canned: true },
		rebuilt: {
			[LOT_PRODUCTION]: LOT_STUB,
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_NEGATIVE_CALL]),
		},
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	writeFiles({ root: lot.worktree, files: { [LOT_PRODUCTION]: LOT_DONE } })
	await tddIn({ cwd: lot.worktree, argv: ['green'] })
	writeFiles({
		root: lot.worktree,
		files: {
			[LOT_FILE]: JSON.stringify({
				accept: [{ case: LOT_NEGATIVE_CASE, reason: LOT_ACCEPT_REASON }],
			}),
		},
	})
	return lot
}

/** The line `tdd status` gives the case, read from its json. */
export async function statusLineOf(params: {
	lot: RebuiltLot
	label: string
}): Promise<CaseStatusLine | undefined> {
	const status = await tddIn({ cwd: params.lot.worktree, argv: ['status', '--json'] })
	const state = JSON.parse(status.output) as { cases: CaseStatusLine[] }
	return state.cases.find((line) => caseLabel(line) === params.label)
}

/** The person route a note of the lot names for the case, filled from the constant. */
export function personRouteOf(params: { lot: RebuiltLot; label: string }): string {
	return fillMessage({
		template: ACCEPT_PERSON_ROUTE,
		values: { case: shellWord(params.label), lot: basename(params.lot.lotFolder) },
	})
}

/** The note a case-hash reader shows for `standing` of the case in the lot, filled from the constants. */
export function caseHashNoteOf(params: {
	lot: RebuiltLot
	label: string
	standing: 'receipt-not-written' | 'other-version'
}): string {
	return params.standing === 'receipt-not-written'
		? fillMessage({
				template: ACCEPT_STANDING_NOTES.receiptNotWritten,
				values: { file: LOT_FILE_TEST },
			})
		: fillMessage({
				template: ACCEPT_STANDING_NOTES.otherVersionRed,
				values: {
					file: LOT_FILE_TEST,
					laneRoute: laneRouteOf(params.label),
					personRoute: personRouteOf(params),
				},
			})
}

/** The lane route a hook note names for the case, filled from the constant. */
export function laneRouteOf(label: string): string {
	return fillMessage({ template: ACCEPT_LANE_ROUTE, values: { case: shellWord(label) } })
}

/** The first line of `output` that names `label` (the double case unless said). */
export function lineOf(output: string, label: string = LOT_DOUBLE_CASE): string {
	return output.split('\n').find((line) => line.includes(label)) ?? 'no line names the case'
}

/** The kinds of the case's receipts in a worktree's ledger, oldest first (the double case unless said). */
export function kindsOf(root: string, label: string = LOT_DOUBLE_CASE): string[] {
	const ledger = readLedger(root)
	if ('failure' in ledger) return []
	return ledger.entries
		.filter(
			(entry): entry is TddReceipt =>
				entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === label,
		)
		.map((entry) => entry.kind)
}

/** What an older engine's healing left of the case: its accepted receipt at the hash now, its file frozen, a confirmed line. */
export async function healByOlderEngine(root: string): Promise<void> {
	const listing = await readCaseHashes({ root })
	if ('failure' in listing) throw new Error(listing.failure)
	const found = listing.hashes.get(ADDS)
	if (!found) throw new Error(`the fixture lists no case ${ADDS}`)
	const codeHash = hashTestCode({ root, file: ADD_TEST })
	const fileHash = createHash('sha256')
		.update(readFileSync(join(root, ADD_TEST)))
		.digest('hex')
	const receipt = {
		...receiptOf({ kind: 'accepted', caseHash: found.caseHash, at: HEALED_AT }),
		...found.testCase,
		testFileHash: codeHash,
	}
	const freeze: TddEntry = { kind: 'freeze', files: { [ADD_TEST]: codeHash }, at: HEALED_AT }
	mkdirSync(join(root, '.dialecte'), { recursive: true })
	writeFileSync(
		ledgerPath(root),
		JSON.stringify({ ...ledgerOf([]), entries: [...entriesOf(root), receipt, freeze] }),
	)
	const line = confirmedLineOf({ caseHash: found.caseHash, fileHash })
	appendAcceptLine({ lotFolder: join(root, ...LOT_LINK_SEGMENTS), line: { ...line, case: ADDS } })
}

/** The one case of the revised lot, its assertion the given one. */
function retiredTestText(assertion: string): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		`\tit('one plus two → three', () => { ${assertion} })`,
		'})',
		'',
	].join('\n')
}

/** A revised case accepted on the base, then edited in its test-writer station: it passes on the base still. */
export async function revisedThenEditedLot() {
	const { root, lot } = createLotVitestPackage({
		dialecte: RETIRED_GATE_CONFIG,
		files: { 'src/add.ts': RETIRED_PRODUCTION },
	})
	writeFiles({ root, files: { [RETIRED_FILE]: retiredTestText(ORIGINAL_ASSERTION) } })
	await runTdd({ cwd: root, argv: ['red'], now: () => RETIRED_NOW })
	await acceptOnEvidence({
		root,
		testCase: RETIRED_LABEL,
		reason: RETIRED_ACCEPT_REASON,
		now: RETIRED_NOW,
	})
	await runTdd({ cwd: root, argv: ['red'], now: () => RETIRED_NOW })
	await reviseInStation({
		root,
		lot,
		entries: [{ case: RETIRED_LABEL, reason: RETIRED_REVISION_REASON }],
	})
	writeFiles({ root, files: { [RETIRED_FILE]: retiredTestText(PASSING_EDIT_ASSERTION) } })
	return { root, lot }
}

/** What `tdd green` and then the gate's tdd step answer of the fixture's case `adds`. */
export async function greenAndGateOfAdds(root: string) {
	const green = await runTdd({ cwd: root, argv: ['green'], now: () => RETIRED_NOW })
	const gate = await checkTddReceipts({
		root,
		packageJson: readPackageJson(root),
		measureLot: true,
	})
	const named = green.output.split('\n').find((line) => line.includes(ADDS))
	return {
		exitCode: green.exitCode,
		refused: named?.startsWith(`refused  ${ADDS}  no red receipt`),
		gate: gate.status,
		missing: gate.lines?.some((line) => line.startsWith(`missing receipt  ${ADDS}`)),
	}
}
