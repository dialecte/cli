/** The lots the reader-agreement rows read: each built with the real verbs, one per shape of the ledger. */
import { unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runTdd } from '../src/commands/tdd.ts'
import { tddStepResultOf } from '../src/lib/gate/tdd-step.ts'
import { readPackageJson } from '../src/lib/package-json.ts'
import { caseLabel } from '../src/lib/tdd/case-id.ts'
import { checkTddReceipts } from '../src/lib/tdd/check-tdd-receipts.ts'
import { ledgerPath } from '../src/lib/tdd/tdd-files.ts'
import { LOT_FILE } from '../src/lib/worktree/worktree.constants.ts'
import { ledgerOf } from './accept-standing-fixtures.ts'
import {
	LOT_ACCEPT_REASON,
	LOT_BUGGY,
	LOT_DONE,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_NEGATIVE_CASE,
	LOT_PRODUCTION,
	LOT_STUB,
	LOT_SUM_CALL,
} from './accept-standing-lot.constants.ts'
import { addTestOf, statusLineOf } from './accept-standing-lot.ts'
import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { runHookIn } from './gate-hook.ts'
import { ADD_TEST, IMPLEMENTED, STUB } from './hook-tdd-package.constants.ts'
import { hookPackage, tdd } from './hook-tdd-package.ts'
import { entriesOf } from './identical-runs.ts'
import {
	ADD_FILE,
	ADD_PRODUCTION,
	BASE_CASES,
	DOUBLE_CASE,
	DOUBLE_CALLS,
	DOUBLE_REASON,
	FOUR_WAYS_CALLS,
	FOUR_WAYS_GATE,
	FOUR_WAYS_NOW,
	LATER_ACCEPT_AT,
	SUB_DONE,
	SUB_FILE,
	SUB_STUB,
	SUB_TEST,
	TRIPLE_CASE,
	TRIPLE_REASON,
} from './readers-agree-lot.constants.ts'
import { git, writeFiles } from './scratch-repository.ts'
import {
	acceptOnEvidence,
	createLotVitestPackage,
	handToImplementer,
	reviseInStation,
	testFileOf,
} from './tdd-store-lot-package.ts'

import type { CaseStatusLine } from '../src/lib/tdd/tdd.types.ts'

/** The case lines of `tdd status --json` in `root`, and the top keys of that output. */
export async function statusOf(root: string): Promise<{ keys: string[]; cases: CaseStatusLine[] }> {
	const status = await runTdd({ cwd: root, argv: ['status', '--json'], now: () => new Date() })
	const state = JSON.parse(status.output) as { cases: CaseStatusLine[] }
	return { keys: Object.keys(state), cases: state.cases }
}

/** The gate's tdd check of `root`, as `gate --full` and the hook run it. */
export function checkOf(root: string) {
	return checkTddReceipts({ root, packageJson: readPackageJson(root), measureLot: true })
}

/**
 * A case red at a stub, a file then put back to the base and a second red (flagged rollback), the file restored, a red,
 * then the green: what `tdd status`, the gate's tdd step and the hook answer of it.
 */
export async function rollbackThenGreen() {
	const { root } = hookPackage({ declared: true })
	const extra = { 'src/extra.ts': 'export const EXTRA = 1\n' }
	writeFiles({ root, files: { 'src/add.ts': STUB, ...extra, 'src/add.test.ts': ADD_TEST } })
	await tdd({ root, argv: ['red'] })
	unlinkSync(join(root, 'src/extra.ts'))
	writeFiles({ root, files: { 'src/add.test.ts': ADD_TEST.replace('toBe(3)', 'toEqual(3)') } })
	await tdd({ root, argv: ['red'] })
	writeFiles({ root, files: extra })
	await tdd({ root, argv: ['red'] })
	writeFiles({ root, files: { 'src/add.ts': IMPLEMENTED } })
	await tdd({ root, argv: ['green'] })
	git({ root, args: ['add', '-A'] })
	const { cases } = await statusOf(root)
	const checked = await checkOf(root)
	const gate = tddStepResultOf(checked)
	const hook = await runHookIn({ cwd: root })
	return {
		status: cases.map((line) => `${line.status}  ${caseLabel(line)}`),
		gate: gate.status,
		skipped: gate.details?.filter((line) => line.startsWith('skipped  ')),
		hook: hook.exitCode,
	}
}

function addTestsOf(calls: Record<string, string>): string {
	return testFileOf({ name: 'add', from: './add.ts', calls })
}

/**
 * A lot whose four cases are proven four ways: one green, one accepted, one revised and one unchanged, every file
 * staged; what `tdd status`, the gate's tdd step and the hook answer of them.
 */
export async function provenFourWays() {
	const { root, lot } = createLotVitestPackage({
		dialecte: FOUR_WAYS_GATE,
		files: { 'src/add.ts': ADD_PRODUCTION, [ADD_FILE]: addTestsOf(BASE_CASES) },
	})
	async function run(argv: string[]) {
		await runTdd({ cwd: root, argv, now: () => FOUR_WAYS_NOW })
	}
	writeFiles({
		root,
		files: {
			[ADD_FILE]: addTestsOf({ ...BASE_CASES, ...DOUBLE_CALLS }),
			'src/sub.ts': SUB_STUB,
			[SUB_FILE]: SUB_TEST,
		},
	})
	await run(['red'])
	await acceptOnEvidence({ root, testCase: DOUBLE_CASE, reason: DOUBLE_REASON, now: FOUR_WAYS_NOW })
	await run(['red'])
	await reviseInStation({ root, lot, entries: [{ case: TRIPLE_CASE, reason: TRIPLE_REASON }] })
	writeFiles({ root, files: { [ADD_FILE]: addTestsOf({ ...FOUR_WAYS_CALLS }) } })
	await run(['red'])
	await handToImplementer({ root })
	writeFiles({ root, files: { 'src/sub.ts': SUB_DONE } })
	await run(['green'])
	git({ root, args: ['add', '-A'] })
	const status = await statusOf(root)
	const check = await checkOf(root)
	const gate = tddStepResultOf(check)
	const hook = await runHookIn({ cwd: root })
	return {
		status: Object.fromEntries(status.cases.map((line) => [caseLabel(line), line.status])),
		judged: Object.fromEntries((check.cases ?? []).map((judged) => [judged.label, judged.status])),
		keys: [...status.keys, ...Object.keys(gate)],
		hook: hook.exitCode,
	}
}

/**
 * The `tdd status` line of a case red at a stub, then holding a newer accepted receipt whose entry the lot file names
 * by hand: the lot store holds no evidence of it.
 */
export async function unverifiedAcceptAfterRedLine() {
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
	writeFiles({
		root: lot.worktree,
		files: {
			[LOT_FILE]: JSON.stringify({
				accept: [{ case: LOT_NEGATIVE_CASE, reason: LOT_ACCEPT_REASON }],
			}),
		},
	})
	const entries = entriesOf(lot.worktree)
	const red = entries.flatMap((entry) =>
		entry.kind === 'red' && `${entry.file}::${entry.name}` === LOT_NEGATIVE_CASE ? [entry] : [],
	)
	const accepted = red.map((receipt) => ({
		...receipt,
		kind: 'accepted' as const,
		at: LATER_ACCEPT_AT,
	}))
	writeFileSync(
		ledgerPath(lot.worktree),
		JSON.stringify({ ...ledgerOf([]), entries: [...entries, ...accepted] }),
	)
	return statusLineOf({ lot, label: LOT_NEGATIVE_CASE })
}
