/**
 * The gate's tdd step on a package without vitest: it judges the change while the package's own receipts hold a red.
 * And the printed way out for a test moved between such packages ends in a commit their hook lets through.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { CORRUPT_LEDGER_TEXT } from '../../test/left-change-lot.constants.ts'
import { gateStepOf } from '../../test/orphaned-reds-lot.ts'
import { git } from '../../test/scratch-repository.ts'
import { GREEN_SUMMARY, VITEST_MANIFEST } from '../../test/tdd-ledger-package.constants.ts'
import {
	commitThroughHook,
	elsewhereLine,
	entriesOf,
	handRed,
	kindsOf,
	manifest,
	movedUnderHook,
	prove,
	repository,
	stepOf,
	stripPackages,
	tdd,
	walkChangedCode,
	write,
} from '../../test/tdd-ledger-package.ts'
import {
	ADD_FILE,
	ADD_ONE_TEST_TEXT,
	ADD_SUBTRACTING_TEXT,
	ADD_TEST_FILE,
} from '../../test/tdd-runners-node-workspace.constants.ts'
import { createNodePackage } from '../../test/tdd-runners-node-workspace.ts'
import {
	ADD_ONE_PYTEST_TEXT,
	ADD_PYTEST_FILE,
	ADDER_FILE,
	ADDER_IMPLEMENTED_TEXT,
	ADDER_SUBTRACTING_TEXT,
	PACKAGE_TOML_TEXT,
	TRIVIAL_TEST_TEXT,
} from '../../test/tdd-runners-python-workspace.constants.ts'
import { createPythonPackage } from '../../test/tdd-runners-python-workspace.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { appendEntries, ledgerPath } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const CASE_ONE = `${ADD_PYTEST_FILE}::test_one`
const ROOT_FILE = 'tests/test_root.py'
const VITEST_TEST_TEXT = "import { it } from 'vitest'\nit('one', () => {})\n"
const SKIPPED = { status: 'skipped', reason: 'the package does not test with vitest' }

/** What the gate says of a red whose file left the change, whole. */
const LEFT_CHANGE_DETAIL =
	"its file is no longer part of the change (deleted, or restored to the base's text), so its red has no green: restore the file as its red froze it, or record its new name with `lot moved <old> <new> <reason>` and run `tdd red`, or, when its red was earned by a wrong test form and the case was dropped, a person retires it: `lot gone <case> <reason> --by <person> --lot <lot>`"

function leftChangeLine(label: string): string {
	return ['refused', label, LEFT_CHANGE_DETAIL].join('  ')
}

/** One pytest package at the repository top, its code subtracting. */
function single(committed: Record<string, string> = {}): string {
	return createPythonPackage({
		committed: { [ADDER_FILE]: ADDER_SUBTRACTING_TEXT, ...committed },
	})
}

/** `test_one` written in `file` of the package at `folder`, then proven red. */
async function redIn(params: { folder: string; file?: string }): Promise<void> {
	const { folder, file = ADD_PYTEST_FILE } = params
	write({ folder, file, text: ADD_ONE_PYTEST_TEXT })
	const red = await tdd({ cwd: folder, verb: 'red' })
	expect(red.cases).toEqual([`red ${file}::test_one`])
}

/** Row 1: a new test file proven red in one package, then deleted. */
async function redThenDeleted(): Promise<string> {
	const root = single()
	await redIn({ folder: root })
	rmSync(join(root, ADD_PYTEST_FILE))
	return root
}

/** Row 8: the same inside `packages/a`. */
async function nestedRedThenDeleted(): Promise<string> {
	const packageA = join(repository(), 'packages/a')
	await redIn({ folder: packageA })
	rmSync(join(packageA, ADD_PYTEST_FILE))
	return packageA
}

function commitAll(root: string): void {
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '-m', 'test: proven'] })
}

describe('the gate tdd step without vitest', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each([
		{ id: '1: a new pytest file red, deleted', label: CASE_ONE, arrange: redThenDeleted },
		{
			id: '2: a base pytest file rewritten, red, restored',
			label: CASE_ONE,
			arrange: async function redThenRestored() {
				const root = single({ [ADD_PYTEST_FILE]: TRIVIAL_TEST_TEXT })
				await redIn({ folder: root })
				write({ folder: root, file: ADD_PYTEST_FILE, text: TRIVIAL_TEST_TEXT })
				return root
			},
		},
		{
			id: '3: red then green, the file deleted, the code broken again',
			label: CASE_ONE,
			arrange: async function greenThenDeleted() {
				const root = single()
				await prove({ folder: root })
				rmSync(join(root, ADD_PYTEST_FILE))
				write({ folder: root, file: ADDER_FILE, text: ADDER_SUBTRACTING_TEXT })
				return root
			},
		},
		{
			id: '4: a new node:test file red, deleted',
			label: `${ADD_TEST_FILE}::add > one`,
			arrange: async function nodeRedThenDeleted() {
				const root = createNodePackage({
					committed: { [ADD_FILE]: ADD_SUBTRACTING_TEXT },
					written: { [ADD_TEST_FILE]: ADD_ONE_TEST_TEXT },
				})
				const red = await tdd({ cwd: root, verb: 'red' })
				expect(red.cases).toEqual([`red ${ADD_TEST_FILE}::add > one`])
				rmSync(join(root, ADD_TEST_FILE))
				return root
			},
		},
		{
			id: '5: a red pytest file that testpaths no longer reaches',
			label: CASE_ONE,
			arrange: async function redThenOutOfTestpaths() {
				const root = single({ 'other/.keep': '' })
				await redIn({ folder: root })
				const toml = PACKAGE_TOML_TEXT.replace('["tests"]', '["other"]')
				write({ folder: root, file: 'pyproject.toml', text: toml })
				return root
			},
		},
		{ id: '8: row 1 inside packages/a', label: CASE_ONE, arrange: nestedRedThenDeleted },
	])('$id -> failed, one left-change line', async ({ label, arrange }) => {
		const root = await arrange()

		const step = await gateStepOf({ root })

		expect({
			status: step.status,
			refused: step.lines.filter((line) => line.startsWith('refused ')),
		}).toEqual({ status: 'failed', refused: [leftChangeLine(label)] })
	})

	it.each([
		{
			id: '6: the step where the red ran',
			arrange: async function atTheRed() {
				const root = await redThenDeleted()
				return { redAt: root, judged: root }
			},
		},
		{
			id: '16: the step in packages/b, which never ran tdd',
			arrange: async function atASibling() {
				const root = repository()
				const redAt = join(root, 'packages/a')
				await redIn({ folder: redAt })
				return { redAt, judged: join(root, 'packages/b') }
			},
		},
	])('an unreadable ledger, $id -> failed, naming the file', async ({ arrange }) => {
		const { redAt, judged } = await arrange()
		writeFileSync(ledgerPath(redAt), CORRUPT_LEDGER_TEXT)

		const { status, reason } = await gateStepOf({ root: judged })

		expect({ status, reason }).toEqual({
			status: 'failed',
			reason: `the receipts in ${ledgerPath(judged)} cannot be read (not JSON); move it aside to start again`,
		})
	})

	it.each([
		{
			id: '7: an own red then green already in the base',
			receipts: ['red', 'freeze', 'green'],
			arrange: async function provenAndCommitted() {
				const root = single()
				await prove({ folder: root })
				commitAll(root)
				return { root, judged: root }
			},
		},
		{
			id: '9: the same beside the unnamed red then green of a sibling, the code changed',
			receipts: ['red', 'freeze', 'green', 'red', 'freeze', 'green'],
			arrange: async function besideASibling() {
				const root = repository()
				const judged = join(root, 'packages/b')
				await prove({ folder: judged, file: 'tests/test_b.py' })
				await prove({ folder: join(root, 'packages/a') })
				const entries = entriesOf(root).map((entry) =>
					entry.package === 'packages/a' ? { ...entry, package: undefined } : entry,
				)
				writeFileSync(ledgerPath(root), JSON.stringify({ version: 3, entries }))
				commitAll(root)
				write({ folder: judged, file: 'extra.py', text: 'y = 1\n' })
				return { root, judged }
			},
		},
	])('$id -> passed, no refused line', async ({ receipts, arrange }) => {
		const { root, judged } = await arrange()

		const step = await stepOf(judged)

		expect({
			status: step.status,
			note: step.note,
			refused: step.refused,
			receipts: kindsOf(root),
		}).toEqual({ status: 'passed', note: 'no test case of the change', refused: [], receipts })
	})

	it.each([
		{
			id: '10: a sibling proven red then green, the step in b',
			receipts: ['red', 'freeze', 'green'],
			arrange: async function siblingFromNested() {
				const root = repository()
				await prove({ folder: join(root, 'packages/a') })
				write({ folder: root, file: 'packages/b/extra.py', text: 'y = 1\n' })
				return { root, judged: join(root, 'packages/b') }
			},
		},
		{
			id: '11: the same committed, the step at the top',
			receipts: ['red', 'freeze', 'green'],
			arrange: async function siblingFromTheTop() {
				const root = repository()
				await prove({ folder: join(root, 'packages/a') })
				commitAll(root)
				write({ folder: root, file: 'extra.py', text: 'y = 1\n' })
				return { root, judged: root }
			},
		},
		{
			id: '12: a vitest sibling with hand-written receipts, the step at the top',
			receipts: ['red', 'green'],
			arrange: async function vitestSibling() {
				const root = repository({ 'packages/a/package.json': manifest(VITEST_MANIFEST) })
				const packageA = join(root, 'packages/a')
				write({ folder: packageA, file: ADD_TEST_FILE, text: VITEST_TEST_TEXT })
				const hash = 'a'.repeat(64)
				const receipt = {
					file: ADD_TEST_FILE,
					name: 'add > one',
					project: '',
					testFileHash: hash,
					caseHash: hash,
					productionHash: hash,
					at: '2026-12-27T10:00:00.000Z',
				}
				appendEntries({
					root: packageA,
					entries: [
						{ ...receipt, kind: 'red' },
						{ ...receipt, kind: 'green' },
					],
				})
				return { root, judged: root }
			},
		},
		{
			id: '13: row 8, no entry naming a package',
			receipts: ['red', 'freeze'],
			arrange: async function unnamedNested() {
				const judged = await nestedRedThenDeleted()
				stripPackages(judged)
				return { root: judged, judged }
			},
		},
		{
			id: '13: row 1, no entry naming a package, one package at the top',
			receipts: ['red', 'freeze'],
			arrange: async function unnamedAtTheTop() {
				const root = await redThenDeleted()
				stripPackages(root)
				return { root, judged: root }
			},
		},
		{
			id: '14: an unchanged receipt and its freeze, no red',
			receipts: ['unchanged', 'freeze'],
			arrange: async function noRed() {
				const root = single({ [ADD_PYTEST_FILE]: TRIVIAL_TEST_TEXT })
				write({ folder: root, file: ADD_PYTEST_FILE, text: `# note\n${TRIVIAL_TEST_TEXT}` })
				const red = await tdd({ cwd: root, verb: 'red' })
				expect(red.cases).toEqual([`unchanged ${CASE_ONE}`])
				write({ folder: root, file: ADD_PYTEST_FILE, text: TRIVIAL_TEST_TEXT })
				write({ folder: root, file: ADDER_FILE, text: ADDER_IMPLEMENTED_TEXT })
				return { root, judged: root }
			},
		},
		{
			id: '15: the red of a removed sibling, the step in b',
			receipts: ['red', 'freeze'],
			arrange: async function removedSibling() {
				const root = repository()
				handRed(join(root, 'packages/a'))
				rmSync(join(root, 'packages/a'), { recursive: true })
				write({ folder: root, file: 'packages/b/extra.py', text: 'y = 1\n' })
				return { root, judged: join(root, 'packages/b') }
			},
		},
	])('$id -> skipped', async ({ receipts, arrange }) => {
		const { root, judged } = await arrange()

		const { status, reason } = await gateStepOf({ root: judged })

		expect({ status, reason, receipts: kindsOf(root) }).toEqual({ ...SKIPPED, receipts })
	})

	it("17: the top's own red gone beside a nested package's proven red -> only the top's case refused", async () => {
		const root = repository()
		await prove({ folder: join(root, 'packages/a') })
		commitAll(root)
		await redIn({ folder: root, file: ROOT_FILE })
		rmSync(join(root, ROOT_FILE))

		const step = await gateStepOf({ root })

		expect({
			status: step.status,
			refused: step.lines.filter((line) => line.startsWith('refused ')),
		}).toEqual({ status: 'failed', refused: [leftChangeLine(`${ROOT_FILE}::test_one`)] })
	})

	it.each([
		{ id: 'the code in the same package', away: false, greens: [GREEN_SUMMARY, GREEN_SUMMARY] },
		{ id: 'the code in another package', away: true, greens: [GREEN_SUMMARY] },
	])(
		'18: a moved test, $id: a red over changed code, outside a lot -> the commit goes through',
		async (row) => {
			const { away, greens } = row
			const folder = await movedUnderHook({ away })
			const refused = await tdd({ cwd: folder, verb: 'red' })

			const walked = await walkChangedCode({ folder, away })
			const commit = commitThroughHook(folder)

			expect({ route: refused.route, ...walked, commit }).toEqual({
				route: [elsewhereLine(CASE_ONE)],
				red: [`red ${CASE_ONE}`],
				greens,
				commit: { status: 0, tdd: ['ok    tdd  1 case(s) of the change: 1 red then green'] },
			})
		},
	)
})
