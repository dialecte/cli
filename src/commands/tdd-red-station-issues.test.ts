/**
 * `tdd red` in a lot with a running edit station refuses, before any run, the files its definition does not write
 * (D2, D7); a check it cannot settle goes on with a `!` line, a read that fails refuses (D11); a `missing-export`
 * refusal prints the route of the constant (D5).
 */
import { chmodSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { setInputs } from '../../test/gate-generator-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { looseObjectOf } from '../../test/lot-station-workspace.ts'
import { MID_OPERATION_LINE } from '../../test/moved-base-lot.constants.ts'
import { runGateIn } from '../../test/scratch-checks.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	createLotVitestPackage,
	leftByRefusalOf,
	receiptKindsOf,
	testFileOf,
	generatorWriterPackage,
	startTestWriter,
	stationRefusalLines,
	stationStartOf,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-24T12:00:00.000Z')

const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const REORDERED_ADD =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'
const REFORMATTED_ADD =
	'export function add(left: number, right: number): number { return left + right }\n'
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TEST_FILE = 'src/add.test.ts'

const FAILING = testFileOf({
	name: 'add',
	from: './add.ts',
	calls: { four: 'expect(add(1, 2)).toBe(4)' },
})
const STUBBED = testFileOf({
	name: 'twice',
	from: './add.ts',
	calls: { four: 'expect(twice(2)).toBe(4)' },
})

const HELPER_ROUTE = 'route: a test helper belongs in `test/`: move it there'
const MISSING_EXPORT_ROUTE =
	'a value a test asserts is no stub: write the expected text in the test; the implementer adds the constant; a function or class the test imports is a stub, a type is written beside it'
const NOTHING_LEFT = { ledger: false, steps: [] }
const RED_FOUR =
	'red      src/add.test.ts::add > four  assertion: expected 3 to be 4 // Object.is equality'
const UNREAD_ROUTE = 'route: repair what that line names, then run this call again'
const PERMISSION_LINE =
	'git may not read what it names: restore the permissions, then run the call again'

/** The refusal of `tdd red` over `files` in the running test-writer of `root`, under `route`. */
function refusalOf(params: {
	root: string
	files: string[]
	route?: string
	routesBefore?: string[]
}): string {
	return stationRefusalLines({ verb: 'tdd red', ...params }).join('\n')
}

/** A lot vitest package holding `files`, its test-writer running. */
async function writerPackage(files: Record<string, string> = { 'src/add.ts': ADD }) {
	const made = createLotVitestPackage({ files })
	await startTestWriter(made)
	return made
}

function red(root: string) {
	return runTdd({ cwd: root, argv: ['red'], now: () => NOW })
}

/** The case lines of a red answer, and any line about a rollback or a check not made. */
function linesAbout(output: string): string[] {
	return output.split('\n').filter((line) => /^(red|refused) |rolled back|^! /.test(line))
}

const REFUSED_FILES: Array<{
	title: string
	files: Record<string, string>
	changed: Record<string, string>
	refused: string[]
	routesBefore: string[]
}> = [
	{
		title: 'R1b an added file no test imports',
		files: { 'src/add.ts': ADD },
		changed: { 'src/lib/extra.ts': REORDERED_ADD, [TEST_FILE]: FAILING },
		refused: ['src/lib/extra.ts'],
		routesBefore: [],
	},
	{
		title: 'R1c a file production imports too',
		files: { 'src/add.ts': ADD, 'src/uses.ts': "export { built } from './lib/built.ts'\n" },
		changed: {
			'src/lib/built.ts': 'export function built(): number {\n\treturn 3\n}\n',
			[TEST_FILE]: testFileOf({
				name: 'built',
				from: './lib/built.ts',
				calls: { four: 'expect(built()).toBe(4)' },
			}),
		},
		refused: ['src/lib/built.ts'],
		routesBefore: [],
	},
	{
		title: 'R4 a stub plus one real line',
		files: { 'src/add.ts': ADD },
		changed: { 'src/add.ts': `${REORDERED_ADD}${TWICE_STUB}`, [TEST_FILE]: STUBBED },
		refused: ['src/add.ts'],
		routesBefore: [],
	},
	{
		title: 'R4b a helper and a real edit',
		files: { 'src/add.ts': ADD },
		changed: {
			'src/add.ts': REORDERED_ADD,
			'src/lib/built.ts': 'export function built(): number {\n\treturn 3\n}\n',
			[TEST_FILE]: testFileOf({
				name: 'built',
				from: './lib/built.ts',
				calls: { four: 'expect(built()).toBe(4)' },
			}),
		},
		refused: ['src/add.ts', 'src/lib/built.ts'],
		routesBefore: [HELPER_ROUTE],
	},
]

/** A stub added by the running test-writer. */
async function stubOnly(): Promise<string> {
	const { root } = await writerPackage()
	writeFiles({ root, files: { 'src/add.ts': `${ADD}${TWICE_STUB}`, [TEST_FILE]: STUBBED } })
	return root
}

/** Production changed once the test-writer has ended. */
async function writerEnded(): Promise<string> {
	const { root, lot } = await writerPackage()
	const { run } = stationStartOf(root)
	const argv = ['station', lot.name, 'end', 'test-writer', '--run', run]
	await lotCommand({ cwd: root, argv, now: NOW })
	writeFiles({ root, files: { 'src/add.ts': REORDERED_ADD, [TEST_FILE]: FAILING } })
	return root
}

/** Production changed in a package of no lot. */
async function noLot(): Promise<string> {
	const root = createVitestPackage({ files: { 'src/add.ts': ADD } })
	writeFiles({ root, files: { 'src/add.ts': REORDERED_ADD, [TEST_FILE]: FAILING } })
	return root
}

const RUNNING_REDS = [
	{
		title: 'R3 a stub-only change, the red runs',
		arrange: stubOnly,
		line: 'red      src/add.test.ts::add > four  not-implemented: not implemented: twice',
	},
	{ title: 'R6 no running station, red runs', arrange: writerEnded, line: RED_FOUR },
	{ title: 'R6b no lot, red runs', arrange: noLot, line: RED_FOUR },
]

describe('tdd red over a running test-writer', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('R1 a helper in src/ refused, then moved', async () => {
		const { root } = await writerPackage()
		const builder =
			"import { add } from '../../add.ts'\nexport function built(): number {\n\treturn add(1, 2)\n}\n"
		function uses(from: string): string {
			return testFileOf({ name: 'built', from, calls: { four: 'expect(built()).toBe(4)' } })
		}
		writeFiles({
			root,
			files: { 'src/lib/tdd/builder.ts': builder, [TEST_FILE]: uses('./lib/tdd/builder.ts') },
		})

		const refused = await red(root)
		const left = leftByRefusalOf(root)
		mkdirSync(join(root, 'test'))
		renameSync(join(root, 'src/lib/tdd/builder.ts'), join(root, 'test/builder.ts'))
		writeFiles({
			root,
			files: {
				'test/builder.ts': builder.replace('../../add.ts', '../src/add.ts'),
				[TEST_FILE]: uses('../test/builder.ts'),
			},
		})
		const moved = await red(root)

		expect({
			refused: { exitCode: refused.exitCode, output: refused.output },
			left,
			moved: { exitCode: moved.exitCode, lines: linesAbout(moved.output) },
			receipts: receiptKindsOf(root),
		}).toEqual({
			refused: {
				exitCode: 1,
				output: refusalOf({ root, files: ['src/lib/tdd/builder.ts'], route: HELPER_ROUTE }),
			},
			left: NOTHING_LEFT,
			moved: {
				exitCode: 0,
				lines: [RED_FOUR],
			},
			receipts: [{ kind: 'red', flags: [] }],
		})
	})

	it('R2 a reformat refused, restored, red', async () => {
		const { root } = await writerPackage()
		writeFiles({ root, files: { 'src/add.ts': REFORMATTED_ADD, [TEST_FILE]: FAILING } })

		const refused = await red(root)
		const left = leftByRefusalOf(root)
		const { tree } = stationStartOf(root)
		writeFileSync(join(root, 'src/add.ts'), git({ root, args: ['show', `${tree}:./src/add.ts`] }))
		const restored = await red(root)

		expect({
			refused: { exitCode: refused.exitCode, output: refused.output },
			left,
			restored: { exitCode: restored.exitCode, lines: linesAbout(restored.output) },
			receipts: receiptKindsOf(root),
		}).toEqual({
			refused: {
				exitCode: 1,
				output: refusalOf({ root, files: ['src/add.ts'] }),
			},
			left: NOTHING_LEFT,
			restored: {
				exitCode: 0,
				lines: [RED_FOUR],
			},
			receipts: [{ kind: 'red', flags: [] }],
		})
	})

	it('R1d a helper importing vitest', async () => {
		const { root } = await writerPackage()
		const helper =
			"import { expect } from 'vitest'\nexport function check(value: number): void {\n\texpect(value).toBe(4)\n}\n"
		writeFiles({
			root,
			files: {
				'src/lib/check.ts': helper,
				[TEST_FILE]: testFileOf({
					name: 'check',
					from: './lib/check.ts',
					calls: { four: 'check(3)' },
				}),
			},
		})

		const answered = await red(root)

		expect({ exitCode: answered.exitCode, output: answered.output }).toEqual({
			exitCode: 1,
			output: refusalOf({ root, files: ['src/lib/check.ts'], route: HELPER_ROUTE }),
		})
	})

	it.each(REFUSED_FILES)('$title', async ({ files, changed, refused: named, routesBefore }) => {
		const { root } = await writerPackage(files)
		writeFiles({ root, files: changed })

		const answered = await red(root)

		expect({
			exitCode: answered.exitCode,
			output: answered.output,
			left: leftByRefusalOf(root),
		}).toEqual({
			exitCode: 1,
			output: refusalOf({ root, files: named, routesBefore }),
			left: NOTHING_LEFT,
		})
	})

	it.each(RUNNING_REDS)('$title', async ({ arrange, line }) => {
		const root = await arrange()

		const answered = await red(root)

		expect({ exitCode: answered.exitCode, lines: linesAbout(answered.output) }).toEqual({
			exitCode: 0,
			lines: [line],
		})
	})

	it('R8 a merge in progress, refused', async () => {
		const { root } = await writerPackage()
		writeFiles({ root, files: { 'src/add.ts': REORDERED_ADD, [TEST_FILE]: FAILING } })
		writeFileSync(join(root, '.git', 'MERGE_HEAD'), git({ root, args: ['rev-parse', 'HEAD'] }))

		const answered = await red(root)

		expect({ exitCode: answered.exitCode, output: answered.output }).toEqual({
			exitCode: 2,
			output: fillMessage({ template: MID_OPERATION_LINE, values: { subcommand: 'red' } }),
		})
	})

	it('R8b the start tree unreadable, refused', async () => {
		const { root, lot } = createLotVitestPackage({ files: { 'src/add.ts': ADD } })
		// a source the start tree alone holds: its subtree is an object of its own
		writeFiles({ root, files: { 'src/only.ts': TWICE_STUB } })
		await startTestWriter({ root, lot })
		const { tree } = stationStartOf(root)
		rmSync(join(root, 'src/only.ts'))
		writeFiles({ root, files: { [TEST_FILE]: FAILING } })
		chmodSync(looseObjectOf({ root, revision: `${tree}:src` }), 0)

		const answered = await red(root)

		const head = `^tdd red: whether the test-writer station of ${lot.name} wrote only what it may is not known: `
		expect({
			exitCode: answered.exitCode,
			output: answered.output,
			left: leftByRefusalOf(root),
		}).toEqual({
			exitCode: 1,
			output: expect.stringMatching(
				new RegExp(
					`${head}[\\s\\S]*Permission denied[\\s\\S]*\\n${UNREAD_ROUTE}\\n${PERMISSION_LINE}$`,
				),
			),
			left: NOTHING_LEFT,
		})
	})

	it('R9 missing exports, one route line', async () => {
		const root = createVitestPackage({ files: { 'src/add.ts': ADD } })
		writeFiles({
			root,
			files: {
				[TEST_FILE]: testFileOf({
					name: 'sub',
					from: './add.ts',
					calls: { one: 'expect(sub(2, 1)).toBe(1)', two: 'expect(sub(3, 1)).toBe(2)' },
				}),
			},
		})

		const answered = await red(root)

		const lines = answered.output.split('\n')
		const cases = lines.filter((line) => line.startsWith('refused'))
		expect({
			exitCode: answered.exitCode,
			cases,
			route: lines.filter((line) => line === MISSING_EXPORT_ROUTE),
			after: lines[lines.indexOf(cases.at(-1) ?? '') + 1],
		}).toEqual({
			exitCode: 1,
			cases: [
				'refused  src/add.test.ts::add > one  missing-export (not a red): sub is not a function',
				'refused  src/add.test.ts::add > two  missing-export (not a red): sub is not a function',
			],
			route: [MISSING_EXPORT_ROUTE],
			after: MISSING_EXPORT_ROUTE,
		})
	})

	it('R10 a generator file, no refusal', async () => {
		const { root, lot } = await generatorWriterPackage({ files: { 'src/add.ts': ADD } })
		setInputs({ lot, inputs: { x: 'two' } })
		const gate = await runGateIn({ cwd: root, argv: ['--fast'] })
		const generated = git({ root, args: ['diff', '--name-only'] }).trim()
		writeFiles({ root, files: { [TEST_FILE]: FAILING } })

		const answered = await red(root)

		expect({
			gate: gate.exitCode,
			generated,
			exitCode: answered.exitCode,
			lines: linesAbout(answered.output),
		}).toEqual({
			gate: 0,
			generated: 'src/x.ts',
			exitCode: 0,
			lines: [RED_FOUR],
		})
	})
})
