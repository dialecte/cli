/**
 * A `tdd green` whose run fails as a whole records the closed cases it ran as refused: the gate then stops passing
 * them on their earlier green.
 */
import { realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	breakHook,
	closedPackage,
	gateOf,
	gatedPackage,
	green,
	lastReceiptOf,
	mendHook,
	movedPackage,
	receiptsOf,
	refusals,
	refusedGate,
	tdd,
} from '../../test/failed-green-run-workspace.ts'
import * as fixture from '../../test/failed-green-run.constants.ts'
import { otherLivePid } from '../../test/other-live-pid.ts'
import { initializeRepository, writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { lockFolderOf } from '../lib/store/lock-folder.ts'
import { RECORD_LOCK_FILE } from '../lib/store/update-record.constants.ts'
import { hashTestCodeText, ledgerPath } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
	vi.unstubAllEnvs()
})

const HOOK_LINE = 'src/calc.test.ts: Error: setup broke (src/calc.test.ts:3)'

describe('tdd green on a run that failed as a whole', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('F1 a green and an unchanged case, then a beforeAll that throws → both recorded refused', async () => {
		const root = await closedPackage()
		const passes = receiptsOf(root)
		breakHook()

		const run = await green({ root })

		expect(run).toEqual({
			exitCode: 1,
			lines: [fixture.UNEXPLAINED, HOOK_LINE, fixture.failedRunLine(2)],
			added: refusals({ names: ['a', 'b'], reason: fixture.FAILED_REASON }),
		})
		const testFileHash = hashTestCodeText({ file: fixture.TEST_FILE, text: fixture.PAIR_TEST })
		for (const name of ['a', 'b'])
			expect(lastReceiptOf({ root, name })).toMatchObject({
				testFileHash,
				caseHash: passes.filter((receipt) => receipt.name === name).at(-1)?.caseHash,
			})
	})

	it.each([
		{ id: 'F2 every case', argv: [] },
		{ id: 'F3 one case named', argv: [`${fixture.TEST_FILE}::hook > a`] },
	])('$id, beside a failed case → every closed case of the file refused', async ({ argv }) => {
		const root = await closedPackage({
			committed: fixture.HOOKED_BASE_TEST,
			changed: fixture.HOOKED_TEST,
		})
		breakHook()
		vi.stubEnv(fixture.FAIL_VARIABLE, '1')

		const run = await green({ root, argv })

		expect(run).toEqual({
			exitCode: 1,
			lines: [
				fixture.OUTSIDE_CASES,
				'src/calc.test.ts > hook: Error: setup broke (src/calc.test.ts:4)',
				'failed: src/calc.test.ts > c: expected +0 to be 1 // Object.is equality',
				fixture.failedRunLine(3),
			],
			added: refusals({ names: ['c', 'hook > a', 'hook > b'], reason: fixture.FAILED_REASON }),
		})
	})

	it('F4 the cases still red → no receipt, no added line', async () => {
		const root = gatedPackage({
			'src/calc.ts': fixture.CALC_STUB,
		})
		writeFiles({ root, files: { [fixture.TEST_FILE]: fixture.PAIR_TEST } })
		writeFiles({
			root,
			files: { 'src/calc.ts': fixture.CALC_STUB.replace('return left + right', 'return 0') },
		})
		await tdd({ root, argv: ['red'] })
		writeFileSync(join(root, 'src/calc.ts'), fixture.CALC)
		breakHook()

		const run = await green({ root })

		expect(run).toEqual({ exitCode: 1, lines: [fixture.UNEXPLAINED, HOOK_LINE], added: [] })
	})

	it('F5 a red flagged rollback after the green → the case is still closed, refused', async () => {
		const root = gatedPackage({
			'src/calc.ts': fixture.CALC,
			[fixture.TEST_FILE]: fixture.HOOKED_BASE_TEST,
		})
		writeFiles({ root, files: { [fixture.TEST_FILE]: `${fixture.HOOKED_BASE_TEST}// edited\n` } })
		await tdd({ root, argv: ['red'] })
		writeFileSync(join(root, 'src/calc.ts'), `${fixture.CALC}// refactored\n`)
		await tdd({ root, argv: ['green'] })
		writeFileSync(join(root, 'src/calc.ts'), fixture.CALC)
		vi.stubEnv(fixture.FAIL_VARIABLE, '1')
		await tdd({ root, argv: ['red'] })
		expect(lastReceiptOf({ root, name: 'c' })).toMatchObject({ kind: 'red', flags: ['rollback'] })
		vi.stubEnv(fixture.FAIL_VARIABLE, '')
		breakHook()

		const run = await green({ root })

		expect(run).toEqual({
			exitCode: 1,
			lines: [
				fixture.UNEXPLAINED,
				'src/calc.test.ts > hook: Error: setup broke (src/calc.test.ts:4)',
				fixture.failedRunLine(2),
			],
			added: refusals({ names: ['c', 'hook > a'], reason: fixture.FAILED_REASON }),
		})
	})

	it('F6 the vitest file passes, then the node runner fails → the closed cases of both refused', async () => {
		const root = await closedPackage({ files: { [fixture.NODE_FILE]: fixture.NODE_TEST } })
		expect(lastReceiptOf({ root, name: 'n' })).toMatchObject({ kind: 'green' })
		vi.stubEnv(fixture.SWITCH_VARIABLE, '1')

		const run = await green({ root })

		expect({ ...run, lines: [run.lines[0], run.lines.at(-1)] }).toEqual({
			exitCode: 1,
			lines: [fixture.NODE_UNEXPLAINED, fixture.failedRunLine(3)],
			added: refusals({ names: ['a', 'b', 'n'], reason: fixture.FAILED_REASON }),
		})
	})

	it('F7 a file moved with its bytes, no receipt → its cases refused, but the one a true skipIf skipped', async () => {
		const root = movedPackage()
		breakHook()

		const run = await green({ root })

		expect(run).toEqual({
			exitCode: 1,
			lines: [
				fixture.UNEXPLAINED,
				'src/moved.test.ts: Error: setup broke (src/moved.test.ts:3)',
				fixture.failedRunLine(1),
			],
			added: refusals({ names: ['a'], reason: fixture.FAILED_REASON }),
		})
		const refused = lastReceiptOf({ root, name: 'a' })
		mendHook()
		await tdd({ root, argv: ['green'] })
		const passed = lastReceiptOf({ root, name: 'a' })
		expect(passed).toMatchObject({ kind: 'unchanged' })
		expect(refused).toMatchObject({
			file: fixture.MOVED_FILE,
			testFileHash: hashTestCodeText({ file: fixture.MOVED_FILE, text: fixture.GATED_TEST }),
			caseHash: passed?.caseHash,
		})
	})

	it('F7b a moved file’s case whose last red is at an edit since undone → refused once, the gate does not count it', async () => {
		const root = movedPackage()
		const edited = fixture.GATED_TEST.replace('toBe(3)', 'toBe(4)')
		writeFiles({ root, files: { [fixture.MOVED_FILE]: edited } })
		await tdd({ root, argv: ['red'] })
		expect(lastReceiptOf({ root, name: 'a' })).toMatchObject({ kind: 'red' })
		writeFiles({ root, files: { [fixture.MOVED_FILE]: fixture.GATED_TEST } })
		breakHook()

		const run = await green({ root })

		expect(run).toEqual({
			exitCode: 1,
			lines: [
				fixture.UNEXPLAINED,
				'src/moved.test.ts: Error: setup broke (src/moved.test.ts:3)',
				fixture.failedRunLine(1),
			],
			added: refusals({ names: ['a'], reason: fixture.FAILED_REASON }),
		})
		const refused = lastReceiptOf({ root, name: 'a' })
		mendHook()
		const gate = await gateOf(root)
		expect(gate).toEqual(refusedGate([`${fixture.MOVED_FILE}::a`]))
		await tdd({ root, argv: ['green'] })
		const passed = lastReceiptOf({ root, name: 'a' })
		expect(passed).toMatchObject({ kind: 'unchanged' })
		expect(refused).toMatchObject({
			file: fixture.MOVED_FILE,
			testFileHash: hashTestCodeText({ file: fixture.MOVED_FILE, text: fixture.GATED_TEST }),
			caseHash: passed?.caseHash,
		})
	})

	it('F8 the failed run, then the variable removed → tdd green passes, each last run a pass', async () => {
		const root = await closedPackage()
		breakHook()
		await tdd({ root, argv: ['green'] })
		mendHook()

		const run = await tdd({ root, argv: ['green'] })

		expect({
			exitCode: run.exitCode,
			lines: run.lines,
			refused: ['a', 'b'].map((name) => lastReceiptOf({ root, name })?.kind === 'refused'),
		}).toEqual({
			exitCode: 0,
			lines: [
				'unchanged  src/calc.test.ts::a',
				'green    src/calc.test.ts::b',
				'tdd green: 1 green, 1 unchanged, 0 refused',
			],
			refused: [false, false],
		})
	})

	it('F12 the record lock held → the failure, then the ledger’s refusal', async () => {
		const root = await closedPackage()
		const record = ledgerPath(root)
		const lockFolder = lockFolderOf({ worktree: root, record })
		// the expected line is cut as the printed lines are: where the temporary folder is a link, nothing is cut
		const shown = record.replace(`${realpathSync(root)}/`, '')
		writeFiles({
			root: lockFolder,
			files: { [RECORD_LOCK_FILE]: `${otherLivePid()}\n` },
		})
		breakHook()

		const run = await green({ root })

		expect(run).toEqual({
			exitCode: 1,
			lines: [
				fixture.UNEXPLAINED,
				HOOK_LINE,
				`tdd green: the record at ${shown} is locked by process ${otherLivePid()} (started at an unknown time): wait for it or stop it, then run this again; the run's receipts are not written`,
			],
			added: [],
		})
	})

	it('F13 a failed run, its edit of f undone and g written → both green, no rollback flag', async () => {
		const root = gatedPackage({ 'src/f.ts': `${fixture.READY}${fixture.FIRST_STUB}` })
		writeFiles({
			root,
			files: { 'src/g.ts': fixture.SECOND_STUB, 'src/two.test.ts': fixture.TWO_MODULES_TEST },
		})
		await tdd({ root, argv: ['red'] })
		writeFileSync(join(root, 'src/f.ts'), `${fixture.READY}${fixture.FIRST}`)
		await tdd({ root, argv: ['green'] })
		writeFileSync(join(root, 'src/f.ts'), `${fixture.BROKEN_READY}${fixture.FIRST}`)
		await tdd({ root, argv: ['green'] })
		writeFiles({
			root,
			files: { 'src/f.ts': `${fixture.READY}${fixture.FIRST}`, 'src/g.ts': fixture.SECOND },
		})

		const run = await tdd({ root, argv: ['green'] })

		expect({
			exitCode: run.exitCode,
			receipts: ['A', 'B'].map((name) => lastReceiptOf({ root, name })),
		}).toEqual({
			exitCode: 0,
			receipts: [
				expect.objectContaining({ kind: 'green' }),
				expect.objectContaining({ kind: 'green' }),
			],
		})
		expect(receiptsOf(root).flatMap((receipt) => receipt.flags ?? [])).toEqual([])
	})

	it('F14 an untracked nested repository among the production paths → the failure alone, no receipt', async () => {
		const root = await closedPackage()
		initializeRepository({
			root: join(root, 'src', 'nested'),
			files: { 'index.ts': 'export {}\n' },
		})
		breakHook()

		const run = await green({ root })

		expect(run).toEqual({ exitCode: 1, lines: [fixture.UNEXPLAINED, HOOK_LINE], added: [] })
	})

	it('G1 the failed run, then gate --fast → tdd fails naming both cases', async () => {
		const root = await closedPackage()
		breakHook()
		await tdd({ root, argv: ['green'] })
		mendHook()

		const gate = await gateOf(root)

		expect(gate).toEqual(refusedGate([`${fixture.TEST_FILE}::a`, `${fixture.TEST_FILE}::b`]))
	})
})
