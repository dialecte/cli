/** A tdd red belongs to the package that wrote it: a test arriving in another one is proven there anew. */
import { cpSync } from 'node:fs'
import { join } from 'node:path'

import { endRun, overwriteFile, startStep } from '../../test/frozen-edit-lot.ts'
import { expectedRefusalsOf } from '../../test/left-change-lot.ts'
import { rawEndLines } from '../../test/station-tree-lot.ts'
import {
	CASE_ONE,
	CASE_TWO,
	B_FILE,
	CASE_B,
	NONE_TEXT,
	NARROW_TEXT,
	TWICE_STUB_TEXT,
	TWICE_TEXT,
	TWO_CASES_TEXT,
	OTHER_CALL_TEXT,
	EDITED_CALL_TEXT,
	GREEN_SUMMARY,
	VITEST_MANIFEST,
} from '../../test/tdd-ledger-package.constants.ts'
import {
	manifest,
	repository,
	write,
	tdd,
	stepOf,
	prove,
	entriesOf,
	kindsOf,
	stripPackages,
	copiedRepository,
	walk,
	handRed,
	copiedThenGrown,
	movedToAnotherPath,
	movedUnchanged,
	lotWithNestedEntry,
	renamedTo,
	onePackageWithRed,
} from '../../test/tdd-ledger-package.ts'
import {
	ADD_ONE_PYTEST_TEXT,
	ADD_PYTEST_FILE,
	ADDER_FILE,
	ADDER_IMPLEMENTED_TEXT,
	ADDER_SUBTRACTING_TEXT,
} from '../../test/tdd-runners-python-workspace.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PROVE_ANEW =
	'change the code to a content it never had, so that this case fails and the cases already proven here still pass (or move their test files out for this run), and run tdd red; put the code back, and any test file you moved out, with one more line (an empty one will do) in each code file you changed, or, when the code is in another package, in a production file of this one, and run tdd green; take those lines out, and run tdd green again'

function elsewhereLine(cases: string): string {
	return `receipts of another package do not count here: ${cases} - prove it in this one (in a lot, end a running test-writer station first): ${PROVE_ANEW}`
}

const UNNAMED_LINE = `2 receipt(s) name no package (an older build wrote them, and another package may count them as its own): ${CASE_ONE} - to prove one anew in its own package, edit its test call (a comment does not count; in a lot, do it in a test-writer station and end that station), then ${PROVE_ANEW}`

describe('the ledger names its package', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('P1: tdd red in packages/a then at the top -> the entries name packages/a, then the empty string', async () => {
		const root = repository()
		const packageA = join(root, 'packages/a')
		write({ folder: packageA, file: ADD_PYTEST_FILE, text: ADD_ONE_PYTEST_TEXT })
		await tdd({ cwd: packageA, verb: 'red' })
		write({ folder: root, file: ADD_PYTEST_FILE, text: ADD_ONE_PYTEST_TEXT })
		await tdd({ cwd: root, verb: 'red' })

		const written = entriesOf(root).map((entry) => [
			entry.kind,
			entry.package,
			entry.kind === 'freeze' ? Object.keys(entry.files).join(' ') : entry.file,
		])
		expect(written).toEqual([
			['red', 'packages/a', ADD_PYTEST_FILE],
			['freeze', 'packages/a', ADD_PYTEST_FILE],
			['red', '', `packages/a/${ADD_PYTEST_FILE}`],
			['red', '', ADD_PYTEST_FILE],
			['freeze', '', `packages/a/${ADD_PYTEST_FILE} ${ADD_PYTEST_FILE}`],
		])
	})

	it('P1: a red, its freeze, a green, a red refused whole and a green refused -> each names packages/a', async () => {
		const root = repository()
		const packageA = join(root, 'packages/a')
		await prove({ folder: packageA })
		write({ folder: packageA, file: ADDER_FILE, text: ADDER_SUBTRACTING_TEXT })
		await tdd({ cwd: packageA, verb: 'red' })
		await tdd({ cwd: packageA, verb: 'green' })

		expect(entriesOf(root).map((entry) => [entry.kind, entry.package])).toEqual(
			['red', 'freeze', 'green', 'refused', 'refused'].map((kind) => [kind, 'packages/a']),
		)
	})

	it.each([
		{
			id: 'P2: b declares vitest beside a proven in a -> passed, no refused line',
			age: (_root: string) => {},
			expected: { status: 'passed', refused: [] },
		},
		{
			id: 'P3: the same, no entry naming a package -> failed, left-change as before',
			age: stripPackages,
			expected: { status: 'failed', refused: expectedRefusalsOf([CASE_ONE]) },
		},
	])('$id', async ({ age, expected }) => {
		const root = repository({ 'packages/b/package.json': manifest(VITEST_MANIFEST) })
		await prove({ folder: join(root, 'packages/a') })
		age(root)

		const { status, refused } = await stepOf(join(root, 'packages/b'))

		expect({ status, refused, receipts: kindsOf(root) }).toEqual({
			...expected,
			receipts: ['red', 'freeze', 'green'],
		})
	})

	it('P4: a nested entry in a lot ledger -> the station end counts all three, the frozen edit is refused', () => {
		const lot = lotWithNestedEntry()
		const [anchor] = rawEndLines({ lot }).slice(-1)
		const run = startStep({ lot, name: 'implementer' })
		overwriteFile({ lot, file: 'src/a.test.ts', text: "it('edited', () => {})\n" })

		const ended = endRun({ lot, name: 'implementer', run, words: [] })

		expect({
			ledgerEntries: anchor?.ledgerEntries,
			exitCode: ended.exitCode,
			listed: ended.output.split('\n').slice(1, -1),
		}).toEqual({ ledgerEntries: 3, exitCode: 2, listed: ['  frozen: src/a.test.ts'] })
	})

	it.each([
		{
			id: 'P5: its folder renamed packages/c',
			judged: renamedTo('packages/c'),
			top: {},
		},
		{
			id: 'P5: its folder renamed packages/A',
			judged: renamedTo('packages/A'),
			top: {},
		},
		{
			id: 'P6: the step at a top declaring vitest',
			judged: (root: string) => root,
			top: VITEST_MANIFEST,
		},
	])('a owes a red, $id -> failed, one left-change line', async ({ judged, top }) => {
		const root = repository({
			'package.json': manifest(top),
			'packages/a/package.json': manifest(VITEST_MANIFEST),
		})
		handRed(join(root, 'packages/a'))

		const { status, refused } = await stepOf(judged(root))

		expect({ status, refused }).toEqual({
			status: 'failed',
			refused: expectedRefusalsOf(['src/add.test.ts::add > one']),
		})
	})

	it('P7: a proven test copied to packages/c -> the gate, tdd red and tdd green there refuse it with the way out', async () => {
		const { packageC } = await copiedRepository()

		const gate = await stepOf(packageC)
		const red = await tdd({ cwd: packageC, verb: 'red' })
		const green = await tdd({ cwd: packageC, verb: 'green' })

		const refused = { cases: [`refused ${CASE_ONE}`], route: [elsewhereLine(CASE_ONE)] }
		expect({
			gate: { status: gate.status, missing: gate.missing, route: gate.route },
			red: { cases: red.cases, route: red.route },
			green: { cases: green.cases, route: green.route },
		}).toEqual({
			gate: {
				status: 'failed',
				missing: [`missing receipt  ${CASE_ONE}`],
				route: [elsewhereLine(CASE_ONE)],
			},
			red: refused,
			green: refused,
		})
	})

	it('P8: the printed steps walked in packages/c -> green with no rollback, then a second case too', async () => {
		const { packageC } = await copiedRepository()
		const refused = await tdd({ cwd: packageC, verb: 'red' })

		const walked = await walk({ folder: packageC, broken: NONE_TEXT })
		const first = await stepOf(packageC)
		write({ folder: packageC, file: 'twice.py', text: TWICE_STUB_TEXT })
		write({ folder: packageC, file: ADD_PYTEST_FILE, text: TWO_CASES_TEXT })
		await tdd({ cwd: packageC, verb: 'red' })
		write({ folder: packageC, file: 'twice.py', text: TWICE_TEXT })
		await tdd({ cwd: packageC, verb: 'green' })
		const second = await stepOf(packageC)

		expect({
			refused: refused.cases,
			red: walked.red.cases,
			green: [walked.green.summary, walked.again.summary],
			rollback: walked.rollback,
			first: first.status,
			second: [second.status, second.note],
		}).toEqual({
			refused: [`refused ${CASE_ONE}`],
			red: [`red ${CASE_ONE}`],
			green: [GREEN_SUMMARY, GREEN_SUMMARY],
			rollback: [],
			first: 'passed',
			second: ['passed', '2 case(s) of the change: 2 red then green'],
		})
	})

	it.each([
		{
			id: 'a second case written in the copy before any run',
			label: CASE_ONE,
			cases: [`refused ${CASE_ONE}`, `red ${CASE_TWO}`],
			arrive: copiedThenGrown,
		},
		{
			id: 'a proven test moved to another path of b',
			label: 'tests/test_sum.py::test_one',
			cases: ['refused tests/test_sum.py::test_one'],
			arrive: movedToAnotherPath,
		},
		{
			id: 'an unchanged case of a moved to b',
			label: CASE_ONE,
			cases: [`refused ${CASE_ONE}`],
			arrive: movedUnchanged,
		},
	])('P9: $id -> the line names the arrived case only', async ({ label, cases, arrive }) => {
		const folder = await arrive()

		const red = await tdd({ cwd: folder, verb: 'red' })
		const gate = await stepOf(folder)

		expect({ cases: red.cases, red: red.route, gate: gate.route }).toEqual({
			cases,
			red: [elsewhereLine(label)],
			gate: [elsewhereLine(label)],
		})
	})

	it('P10: b writes its own other test at the path a proved -> red then green, passed, no line', async () => {
		const root = repository()
		await prove({ folder: join(root, 'packages/a') })
		const packageB = join(root, 'packages/b')
		write({ folder: packageB, file: ADD_PYTEST_FILE, text: OTHER_CALL_TEXT })

		const red = await tdd({ cwd: packageB, verb: 'red' })
		write({ folder: packageB, file: ADDER_FILE, text: ADDER_IMPLEMENTED_TEXT })
		const green = await tdd({ cwd: packageB, verb: 'green' })
		const step = await stepOf(packageB)

		expect({
			red: red.cases,
			green: green.cases,
			route: [...red.route, ...green.route, ...step.route],
			step: step.status,
		}).toEqual({
			red: [`red ${CASE_ONE}`],
			green: [`green ${CASE_ONE}`],
			route: [],
			step: 'passed',
		})
	})

	it.each([
		{
			id: 'a change failing the arrived case only',
			other: OTHER_CALL_TEXT,
			broken: NARROW_TEXT,
			aside: undefined,
			walkedRed: [`red ${CASE_ONE}`, `kept ${CASE_B}`],
		},
		{
			id: 'the same call in both, the proven file moved out for tdd red',
			other: ADD_ONE_PYTEST_TEXT,
			broken: NONE_TEXT,
			aside: B_FILE,
			walkedRed: [`red ${CASE_ONE}`],
		},
	])('P11: the route beside a proven case: $id -> passed, no rollback', async (row) => {
		const root = repository()
		const packageA = join(root, 'packages/a')
		const packageB = join(root, 'packages/b')
		await prove({ folder: packageA })
		const other = row.other.replace('test_one', 'test_b')
		await prove({ folder: packageB, file: B_FILE, text: other, suffix: '# b\n' })
		write({ folder: packageB, file: ADD_PYTEST_FILE, text: ADD_ONE_PYTEST_TEXT })
		const refused = await tdd({ cwd: packageB, verb: 'red' })
		const { broken, aside } = row
		const code = `${ADDER_IMPLEMENTED_TEXT}# b\n`
		const walked = await walk({ folder: packageB, broken, aside, code })
		const step = await stepOf(packageB)

		expect({
			refused: [refused.cases, refused.route],
			red: walked.red.cases,
			green: walked.again.cases,
			rollback: walked.rollback,
			step: step.status,
		}).toEqual({
			refused: [[`refused ${CASE_ONE}`, `kept ${CASE_B}`], [elsewhereLine(CASE_ONE)]],
			red: row.walkedRed,
			green: [`green ${CASE_ONE}`, `green ${CASE_B}`],
			rollback: [],
			step: 'passed',
		})
	})

	it('P12: receipts that name no package, in several packages -> the gate and tdd status name them', async () => {
		const root = repository()
		const packageA = join(root, 'packages/a')
		const packageB = join(root, 'packages/b')
		const packageC = join(root, 'packages/c')
		await prove({ folder: packageA })
		stripPackages(root)
		cpSync(packageA, packageC, { recursive: true })
		write({ folder: packageB, file: 'extra.py', text: 'y = 1\n' })

		const inC = await stepOf(packageC)
		const inB = await stepOf(packageB)
		const status = await tdd({ cwd: packageC, verb: 'status' })
		const plain = await tdd({ cwd: packageA, verb: 'green' })
		const last = entriesOf(root).at(-1)
		const afterGreen = await tdd({ cwd: packageA, verb: 'status' })

		expect({
			c: [inC.status, inC.unnamed],
			b: [inB.status, inB.unnamed],
			status: status.unnamed,
			plain: [plain.cases, [last?.kind, last?.package]],
			afterGreen: afterGreen.unnamed,
		}).toEqual({
			c: ['passed', [UNNAMED_LINE]],
			b: ['skipped', [UNNAMED_LINE]],
			status: [UNNAMED_LINE],
			plain: [[`green ${CASE_ONE}`], ['green', 'packages/a']],
			afterGreen: [UNNAMED_LINE],
		})
	})

	it('P13: an unnamed red in one package beside a fixture manifest and a loose test file -> no line', async () => {
		const single = onePackageWithRed()
		await tdd({ cwd: single, verb: 'red' })
		stripPackages(single)
		const step = await stepOf(single)
		const status = await tdd({ cwd: single, verb: 'status' })

		expect({
			receipts: kindsOf(single),
			step: [step.status, step.unnamed],
			status: [status.cases, status.unnamed],
		}).toEqual({
			receipts: ['red', 'freeze'],
			step: ['failed', []],
			status: [[`red ${CASE_ONE}`], []],
		})
	})

	it('P13: the line route walked in packages/a, its test call edited -> passed, the line gone', async () => {
		const root = repository()
		const packageA = join(root, 'packages/a')
		await prove({ folder: packageA })
		stripPackages(root)
		cpSync(packageA, join(root, 'packages/c'), { recursive: true })
		write({ folder: packageA, file: ADD_PYTEST_FILE, text: EDITED_CALL_TEXT })

		const walked = await walk({ folder: packageA, broken: NONE_TEXT })
		const step = await stepOf(packageA)
		const status = await tdd({ cwd: packageA, verb: 'status' })

		expect({
			red: walked.red.cases,
			green: [walked.green.summary, walked.again.summary],
			step: [step.status, step.unnamed],
			status: [status.cases, status.unnamed],
		}).toEqual({
			red: [`red ${CASE_ONE}`],
			green: [GREEN_SUMMARY, GREEN_SUMMARY],
			step: ['passed', []],
			status: [[`green ${CASE_ONE}`], []],
		})
	})
})
