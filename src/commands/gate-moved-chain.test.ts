/**
 * A chain of `lot moved` entries (A→B, B→C), B gone from the change: the red of A carries to C, `tdd green` owes
 * neither A nor B, the gate calls no entry of the chain unused, and a call that differs refuses naming each source.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { lotCommand } from '../../test/lot-command.ts'
import {
	A4B_ACCEPT_AT,
	A4B_ACCEPTED_AT,
	A4B_CALL,
	A4B_EDITED_CALL,
	A4B_REFUSED_AT,
	ACCEPT_A4B_REASON,
	MOVE_REASON,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_FIXED,
	RETIRE_PRODUCTION,
	SPLIT_FROM_FILE,
	SPLIT_FROM_LABEL,
	SPLIT_TO_COMMENT,
	SPLIT_TO_FILE,
	SPLIT_TO_LABEL,
	SPLIT_TO_TITLE,
	SUM_CALL,
} from '../../test/retire-lot.constants.ts'
import { retireTestOf } from '../../test/retire-lot.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { VITEST_START_BOUND_MS } from '../../test/test-timing.constants.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { linesOf } from '../lib/print/print.ts'
import { checkTddReceipts } from '../lib/tdd/check-tdd-receipts.ts'
import {
	ACCEPT_REASON_PREFIXES,
	MOVED_CALL_DIFFERS,
	MOVED_NO_RED,
	UNVERIFIED_WHY,
} from '../lib/tdd/tdd.constants.ts'
import { runGate } from './gate.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

const NOW = new Date('2026-12-25T12:00:00.000Z')
const REASON = 'a split'
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** The labels of the chain's three cases: the same test call under three describe titles. */
const A_LABEL = 'src/a.test.ts::add > one plus two → three'
const B_LABEL = 'src/b.test.ts::sum > one plus two → three'
const C_LABEL = 'src/c.test.ts::total > one plus two → three'

/** A test file of one case in `describe(title)`, its assertion `assertion`. */
function testText(params: { title: string; assertion?: string }): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		`describe('${params.title}', () => {`,
		`\tit('one plus two → three', () => { ${params.assertion ?? 'expect(add(1, 2)).toBe(3)'} })`,
		'})',
		'',
	].join('\n')
}

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

function declare(params: { root: string; moved: { from: string; to: string }[] }): void {
	writeFiles({
		root: params.root,
		files: {
			'.dialecte/lot.json': JSON.stringify({
				moved: params.moved.map((entry) => ({ ...entry, reason: REASON })),
			}),
		},
	})
}

/**
 * A package whose A case was proven red then green, moved to B (red carried, green), then moved again to C with B's
 * file gone: both entries declared, the run still to make. `carryB: false` never runs B: it holds no red.
 */
async function chainPackage(params: { assertion?: string; carryB?: boolean }): Promise<string> {
	const root = createVitestPackage({
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({ root, files: { 'src/add.ts': STUB, 'src/a.test.ts': testText({ title: 'add' }) } })
	await tdd({ cwd: root, argv: ['red'] })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	await tdd({ cwd: root, argv: ['green'] })
	rmSync(join(root, 'src/a.test.ts'))
	if (params.carryB !== false) {
		writeFiles({ root, files: { 'src/b.test.ts': testText({ title: 'sum' }) } })
		declare({ root, moved: [{ from: A_LABEL, to: B_LABEL }] })
		const carried = await tdd({ cwd: root, argv: ['red'] })
		expect(carried.output.split('\n').filter((line) => line.startsWith('red '))).toEqual([
			`red      ${B_LABEL}  moved from ${A_LABEL}  flags: moved`,
		])
		await tdd({ cwd: root, argv: ['green'] })
		rmSync(join(root, 'src/b.test.ts'))
	}
	writeFiles({
		root,
		files: { 'src/c.test.ts': testText({ title: 'total', assertion: params.assertion }) },
	})
	declare({
		root,
		moved: [
			{ from: A_LABEL, to: B_LABEL },
			{ from: B_LABEL, to: C_LABEL },
		],
	})
	return root
}

describe('a chain of moved entries, B gone', { timeout: 6 * VITEST_START_BOUND_MS }, () => {
	it('A→B→C, B carried then moved, C holds the call of A → red carries the red of A to C', async () => {
		const root = await chainPackage({})

		const red = await tdd({ cwd: root, argv: ['red'] })

		expect(red.output.split('\n').filter((line) => line.startsWith('red '))).toEqual([
			`red      ${C_LABEL}  moved from ${A_LABEL}  flags: moved`,
		])
	})

	it('A→B→C, B absent, C carries the red → green owes neither A nor B and refuses no left file', async () => {
		const root = await chainPackage({})
		await tdd({ cwd: root, argv: ['red'] })

		const green = await tdd({ cwd: root, argv: ['green'] })

		expect({
			exitCode: green.exitCode,
			last: green.output.split('\n').at(-1),
		}).toEqual({ exitCode: 0, last: 'tdd green: 1 green, 0 unchanged, 0 refused' })
	})

	it('A→B→C, the call of C differs → red refuses C naming each source tried', async () => {
		const root = await chainPackage({
			assertion: 'expect(add(1, 2)).toBe(3); expect(add(0, 0)).toBe(0)',
		})

		const red = await tdd({ cwd: root, argv: ['red'] })

		expect(red.output.split('\n').filter((line) => line.startsWith('refused '))).toEqual([
			`refused  ${C_LABEL}  ${[B_LABEL, A_LABEL].map((from) => MOVED_CALL_DIFFERS.replace('{from}', () => from)).join('; ')}`,
		])
	})

	it('A→B→C, C carries the red → the gate reports no unused moved entry', async () => {
		const root = await chainPackage({ carryB: false })
		const red = await tdd({ cwd: root, argv: ['red'] })
		await tdd({ cwd: root, argv: ['green'] })

		const gate = await runGate({ cwd: root, argv: ['--declare', 'src/'] })

		expect({
			carried: red.output.split('\n').filter((line) => line.startsWith('red ')),
			unused: gate.output
				.split('\n')
				.map((line) => line.trim())
				.filter((line) => line.startsWith('unused moved entry')),
		}).toEqual({
			carried: [`red      ${C_LABEL}  moved from ${A_LABEL}  flags: moved`],
			unused: [],
		})
	})

	it('A→B→C, B carried then gone, C holds the call of A under another describe, before any red of C → status owes no red of A or B', async () => {
		const root = await chainPackage({})

		const status = await tdd({ cwd: root, argv: ['status'] })

		expect(status.output.split('\n').filter((line) => line.startsWith('refused '))).toEqual([])
	})
})

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/**
 * A lot whose case A (alone in its file) passes on the lot base and is accepted with no red, then moved to C in
 * another file under another describe title, its file holding a line more than A's: A's file deleted, the move declared
 * through `lot moved`, the run of C still to make. C holds A's call, or `call` when given: then the lot base sums wrong
 * and the production is put right in the worktree after A's accept, so the edited C passes here and fails on the base.
 */
async function acceptedThenMovedLot(params: { call?: string } = {}): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: params.call === undefined ? RETIRE_FIXED : RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL]),
		},
		source: { canned: true },
		rebuilt: { [SPLIT_FROM_FILE]: retireTestOf([A4B_CALL]) },
		from: false,
	})
	const { worktree } = lot
	await tddIn({ cwd: worktree, argv: ['red'], now: A4B_REFUSED_AT })
	await lotCommand({
		cwd: worktree,
		argv: ['accept', SPLIT_FROM_LABEL, ACCEPT_A4B_REASON],
		now: A4B_ACCEPT_AT,
	})
	await tddIn({ cwd: worktree, argv: ['red'], now: A4B_ACCEPTED_AT })
	writeFiles({
		root: worktree,
		files: {
			...(params.call === undefined ? {} : { [RETIRE_PRODUCTION]: RETIRE_FIXED }),
			[SPLIT_TO_FILE]: `${retireTestOf([params.call ?? A4B_CALL]).replace("describe('add'", `describe('${SPLIT_TO_TITLE}'`)}${SPLIT_TO_COMMENT}\n`,
		},
	})
	rmSync(join(worktree, SPLIT_FROM_FILE))
	await lotCommand({
		cwd: worktree,
		argv: ['moved', SPLIT_FROM_LABEL, SPLIT_TO_LABEL, MOVE_REASON],
	})
	return lot
}

describe(
	'an accepted case, no red, moved to another file',
	// lot start, two tdd red runs and the lot accept of the setup, the run under test and its hook or status: up to ten starts
	{ timeout: 10 * VITEST_START_BOUND_MS },
	() => {
		it('A accepted with no red, moved to C holding the call of A, A gone → tdd red accepts C, no refusal', async () => {
			const lot = await acceptedThenMovedLot()

			const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect(
				linesOf(red.output).filter(
					(line) => line.startsWith('accepted ') || line.startsWith('refused '),
				),
			).toEqual([`accepted  ${SPLIT_TO_LABEL}  ${ACCEPT_REASON_PREFIXES.base}${ACCEPT_A4B_REASON}`])
		})

		it('A accepted with no red, moved to C holding an edited call, A gone → tdd red refuses C: A holds no red and its accept does not verify', async () => {
			const lot = await acceptedThenMovedLot({ call: A4B_EDITED_CALL })

			const run = await tddIn({ cwd: lot.worktree, argv: ['red'] })

			expect(
				linesOf(run.output).filter(
					(line) =>
						line.startsWith('accepted ') || line.startsWith('refused ') || line.startsWith('red '),
				),
			).toEqual([
				`refused  ${SPLIT_TO_LABEL}  ${MOVED_NO_RED.replace('{from}', () => SPLIT_FROM_LABEL)}`,
			])
		})

		it('A accepted with no red, moved to C, A gone, tdd red run → the tdd step names no unused accept of A', async () => {
			const lot = await acceptedThenMovedLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })

			const check = await checkTddReceipts({
				root: lot.worktree,
				packageJson: readPackageJson(lot.worktree),
				measureLot: true,
			})

			expect(
				[...(check.lines ?? []), ...(check.details ?? [])].filter((line) =>
					line.includes(`unused accept  ${SPLIT_FROM_LABEL}`),
				),
			).toEqual([])
		})

		it('A accepted with no red, moved to C in another file, A file deleted, tdd red run → the commit hook proves C, no not-read line', async () => {
			const lot = await acceptedThenMovedLot()
			await tddIn({ cwd: lot.worktree, argv: ['red'] })
			git({ root: lot.worktree, args: ['add', '-A'] })

			const hook = await runHookIn({ cwd: lot.worktree })

			const lines = linesOf(hook.output)
			expect({
				exitCode: hook.exitCode,
				tddOk: lines.filter((line) => line.startsWith('ok    tdd')).length,
				tddFailed: lines.filter((line) => line.startsWith('FAIL  tdd')).length,
				notRead: lines.filter((line) => line.includes(UNVERIFIED_WHY.notRead)),
			}).toEqual({ exitCode: 0, tddOk: 1, tddFailed: 0, notRead: [] })
		})
	},
)
