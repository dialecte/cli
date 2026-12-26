/**
 * `tdd green` asks the same check as `tdd red` (D2, D11): refused before any run over what a running test-writer may
 * not write; and what a green or a red prints when a start holds no tree (G4, R7).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import {
	createLotVitestPackage,
	handToImplementer,
	recordOlderCliStart,
	startTestWriter,
	stationRefusalLines,
	stationUncheckedLine,
	stepEventKindsOf,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { TDD_LEDGER_FILE } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-24T12:00:00.000Z')
const AT = '2026-12-24T10:00:00.000Z'

const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const REORDERED_ADD =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TWICE_DONE = 'export function twice(value: number): number {\n\treturn 2 * value\n}\n'

/** A test file of one case `four` calling `name` of `from`. */
function testOf(params: { name: string; from: string; call: string }): string {
	const { name, from, call } = params
	return [
		`import { ${name} } from '${from}'`,
		"import { expect, it } from 'vitest'",
		`it('four', () => { ${call} })`,
		'',
	].join('\n')
}
const ADD_TEST = testOf({ name: 'add', from: './add.ts', call: 'expect(add(2, 2)).toBe(4)' })
const TWICE_TEST = testOf({ name: 'twice', from: './twice.ts', call: 'expect(twice(2)).toBe(4)' })
/** A new failing case of `add`. */
const FAILING_ADD = testOf({ name: 'add', from: './add.ts', call: 'expect(add(1, 2)).toBe(4)' })
const BASE_FILES = { 'src/add.ts': ADD, 'src/add.test.ts': ADD_TEST }

/** The refusal of a green over the production file `file` in the running test-writer of `root`. */
function refusalOf(params: { root: string; file: string }): string {
	const { root, file } = params
	return stationRefusalLines({ verb: 'tdd green', root, files: [file] }).join('\n')
}

function tdd(params: { root: string; verb: 'red' | 'green' }) {
	return runTdd({ cwd: params.root, argv: [params.verb], now: () => NOW })
}

function ledgerTextOf(root: string): string {
	return readFileSync(join(root, '.git', TDD_LEDGER_FILE), 'utf8')
}

/** A lot with a running test-writer: the stub and its test written, its red taken. */
async function redOfStub(): Promise<string> {
	const made = createLotVitestPackage({ files: BASE_FILES })
	await startTestWriter(made)
	writeFiles({
		root: made.root,
		files: { 'src/twice.ts': TWICE_STUB, 'src/twice.test.ts': TWICE_TEST },
	})
	await tdd({ root: made.root, verb: 'red' })
	return made.root
}

/** A lot whose start holds no tree, production changed since the last end, `files` beside; its name. */
function olderStartLot(files: Record<string, string> = {}): { root: string; name: string } {
	const { root } = createLotVitestPackage({ files: { 'src/add.ts': ADD } })
	const name = recordOlderCliStart({ root, at: AT })
	writeFiles({ root, files: { 'src/add.ts': REORDERED_ADD, ...files } })
	return { root, name }
}

describe('tdd green over a running test-writer', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('R5 an implementer station runs', async () => {
		const root = await redOfStub()
		await handToImplementer({ root })
		writeFiles({ root, files: { 'src/twice.ts': TWICE_DONE } })

		const answered = await tdd({ root, verb: 'green' })

		expect({
			exitCode: answered.exitCode,
			lines: answered.output.split('\n').filter((line) => /^(green|refused|!) |may not/.test(line)),
		}).toEqual({
			exitCode: 0,
			lines: ['green    src/twice.test.ts::four'],
		})
	})

	it('G1 real production, refused', async () => {
		const root = await redOfStub()
		writeFiles({ root, files: { 'src/twice.ts': TWICE_DONE } })
		const before = { ledger: ledgerTextOf(root), steps: stepEventKindsOf(root) }

		const answered = await tdd({ root, verb: 'green' })

		expect({
			exitCode: answered.exitCode,
			output: answered.output,
			left: { ledger: ledgerTextOf(root), steps: stepEventKindsOf(root) },
		}).toEqual({
			exitCode: 1,
			output: refusalOf({ root, file: 'src/twice.ts' }),
			left: before,
		})
	})

	it('G2 a stub-only change, green runs', async () => {
		const root = await redOfStub()
		writeFiles({ root, files: { 'src/thrice.ts': TWICE_STUB.replaceAll('twice', 'thrice') } })

		const answered = await tdd({ root, verb: 'green' })

		expect({
			exitCode: answered.exitCode,
			lines: answered.output
				.split('\n')
				.filter((line) => /^(green|unchanged|refused|tdd green:|! )|may not/.test(line)),
		}).toEqual({
			exitCode: 1,
			lines: [
				'refused  src/twice.test.ts::four  still fails: not-implemented: not implemented: twice',
				'tdd green: 0 green, 0 unchanged, 1 refused',
			],
		})
	})

	it('G3 no test file, refused first', async () => {
		const made = createLotVitestPackage({ files: BASE_FILES })
		await startTestWriter(made)
		writeFiles({ root: made.root, files: { 'src/add.ts': REORDERED_ADD } })

		const answered = await tdd({ root: made.root, verb: 'green' })

		expect({
			exitCode: answered.exitCode,
			output: answered.output,
			steps: stepEventKindsOf(made.root),
		}).toEqual({
			exitCode: 1,
			output: refusalOf({ root: made.root, file: 'src/add.ts' }),
			steps: [],
		})
	})

	it('G4 a start with no tree, a ! line', async () => {
		const { root } = createLotVitestPackage({ files: BASE_FILES })
		writeFiles({
			root,
			files: { 'src/twice.ts': TWICE_STUB, 'src/twice.test.ts': TWICE_TEST },
		})
		await tdd({ root, verb: 'red' })
		const name = recordOlderCliStart({ root, at: AT })
		writeFiles({ root, files: { 'src/twice.ts': TWICE_DONE } })

		const answered = await tdd({ root, verb: 'green' })

		expect({ exitCode: answered.exitCode, last: answered.output.split('\n').at(-1) }).toEqual({
			exitCode: 0,
			last: stationUncheckedLine({
				verb: 'tdd green',
				lot: name,
				reason: `changed since the end of run run-older-end (${AT}), maybe before the start: src/twice.ts`,
			}),
		})
	})

	it('R7 a start with no tree, a ! line', async () => {
		const { root, name } = olderStartLot({ 'src/add.test.ts': FAILING_ADD })

		const answered = await tdd({ root, verb: 'red' })

		expect({ exitCode: answered.exitCode, last: answered.output.split('\n').at(-1) }).toEqual({
			exitCode: 0,
			last: stationUncheckedLine({
				verb: 'tdd red',
				lot: name,
				reason: `changed since the end of run run-older-end (${AT}), maybe before the start: src/add.ts`,
			}),
		})
	})

	it('R7c --json, no ! line', async () => {
		const { root } = olderStartLot({ 'src/add.test.ts': FAILING_ADD })

		const answered = await runTdd({ cwd: root, argv: ['red', '--json'], now: () => NOW })

		expect({
			exitCode: answered.exitCode,
			parsed: typeof JSON.parse(answered.output),
			marked: answered.output.includes('! '),
		}).toEqual({ exitCode: 0, parsed: 'object', marked: false })
	})

	it('R7b the ! line under a refusal', async () => {
		const { root, name } = olderStartLot()

		const answered = await tdd({ root, verb: 'red' })

		expect({ exitCode: answered.exitCode, lines: answered.output.split('\n').slice(-1) }).toEqual({
			exitCode: 1,
			lines: [
				stationUncheckedLine({
					verb: 'tdd red',
					lot: name,
					reason: `changed since the end of run run-older-end (${AT}), maybe before the start: src/add.ts`,
				}),
			],
		})
	})
})
