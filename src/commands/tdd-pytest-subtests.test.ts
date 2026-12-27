/**
 * `tdd red` and `tdd green` over a pytest case whose failure is in a subtest: it is a red, and never a green.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { TDD_RUNNERS_SCENARIO_TIMEOUT } from '../../test/tdd-runners-node-workspace.constants.ts'
import {
	ADD_PYTEST_FILE,
	ADDER_FILE,
	ADDER_LIMITED_TEXT,
	ADDER_STUB_TEXT,
	CONFTEST_FILE,
} from '../../test/tdd-runners-python-workspace.constants.ts'
import { createPythonPackage } from '../../test/tdd-runners-python-workspace.ts'
import { SUBTESTS_CONFTEST_TEXT } from '../../test/tdd-subtests-workspace.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

const NOW = new Date('2026-12-27T12:00:00.000Z')

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

/** The receipts of the package's ledger as `<kind> <name>`, oldest first. */
function receiptLines(root: string): string[] {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries.flatMap((entry) =>
		entry.kind === 'freeze' ? [] : [`${entry.kind} ${entry.name}`],
	)
}

/** A package on the stub, its conftest committed, holding `lines` as its test file. */
function stubbedPackage(lines: readonly string[]): string {
	return createPythonPackage({
		committed: { [CONFTEST_FILE]: SUBTESTS_CONFTEST_TEXT },
		written: {
			[ADDER_FILE]: ADDER_STUB_TEXT,
			[ADD_PYTEST_FILE]: ['from adder import add', '', '', ...lines, ''].join('\n'),
		},
	})
}

describe('tdd over a pytest case with subtests', { timeout: TDD_RUNNERS_SCENARIO_TIMEOUT }, () => {
	it('a case whose subtest still fails beside another failing case → tdd green refuses it, no green recorded', async () => {
		const root = stubbedPackage([
			'def test_rows(subtests):',
			'    assert add(1, 2) == 3',
			'    with subtests.test():',
			'        assert add(3, 4) == 7',
			'',
			'',
			'def test_other():',
			'    assert add(5, 1) == 6',
		])
		await tdd({ cwd: root, argv: ['red'] })
		writeFileSync(join(root, ADDER_FILE), ADDER_LIMITED_TEXT)

		const green = await tdd({ cwd: root, argv: ['green'] })

		expect(green.exitCode).toBe(1)
		expect(green.output.split('\n')).toContainEqual(
			expect.stringMatching(/tests\/test_add\.py::test_rows {2}.*still fails: not-implemented/),
		)
		expect(receiptLines(root)).toEqual([
			'red test_rows',
			'red test_other',
			'refused test_rows',
			'refused test_other',
		])
	})

	it('a case calling the stub only in the assert of a subtest → tdd red records it red: not-implemented', async () => {
		const root = stubbedPackage([
			'def test_one(subtests):',
			'    with subtests.test():',
			'        assert add(1, 2) == 3',
		])

		const red = await tdd({ cwd: root, argv: ['red'] })

		expect(red.exitCode).toBe(0)
		expect(red.output.split('\n')).toContainEqual(
			expect.stringMatching(/^red {6}tests\/test_add\.py::test_one {2}not-implemented/),
		)
		expect(receiptLines(root)).toEqual(['red test_one'])
	})
})
