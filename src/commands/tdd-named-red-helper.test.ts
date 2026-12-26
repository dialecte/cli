/**
 * A `tdd red` that names its files and leaves a changed helper unfrozen says so after its summary (the key `note`
 * with `--json`), with the run that freezes it: the whole red for a helper a counting `revised` entry names, the
 * revision then the whole red for one none names. The whole red freezes a revised helper, so `tdd green` passes.
 * No note on a whole red, on a red holding every dependent, or on a refused run.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	createLotVitestPackage,
	reviseEntries,
	reviseInStation,
	startTestWriter,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { hashTestCode } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { TddFreeze, TddLedger } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-26T12:00:00.000Z')
const FIRST = 'src/a.test.ts'
const SECOND = 'src/b.test.ts'
const REASON = 'the helper is rewritten'
const REASON_SLOT = '"<reason>"'

type Helper = { file: string; base: string; edited: string; imported: string }

const CODE_HELPER: Helper = {
	file: 'test/extra.ts',
	base: 'export const EXTRA = 1\n',
	edited: 'export const EXTRA = 2 - 1\n',
	imported: "import { EXTRA as HELPER } from '../test/extra.ts'",
}

const DATA_HELPER: Helper = {
	file: 'test/data.json',
	base: '{"value":1}\n',
	edited: '{ "value": 1 }\n',
	imported: "import HELPER from '../test/data.json'",
}

const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

function testText(params: { helper: Helper; name: string }): string {
	return [
		params.helper.imported,
		"import { add } from './add.ts'",
		"import { expect, it } from 'vitest'",
		'void HELPER',
		`it('${params.name}', () => { expect(add(1, 2)).toBe(3) })`,
		'',
	].join('\n')
}

function baseFiles(helper: Helper): Record<string, string> {
	return {
		'src/add.ts': ADD,
		[helper.file]: helper.base,
		[FIRST]: testText({ helper, name: 'a case' }),
		[SECOND]: testText({ helper, name: 'b case' }),
	}
}

/** The helper and both its test files edited, every case still passing as at the base. */
function editedFiles(helper: Helper): Record<string, string> {
	return {
		[helper.file]: helper.edited,
		[FIRST]: `// edited\n${testText({ helper, name: 'a case' })}`,
		[SECOND]: `// edited\n${testText({ helper, name: 'b case' })}`,
	}
}

function changedLot(helper: Helper = CODE_HELPER): { root: string; lot: StationLot } {
	const made = createLotVitestPackage({ files: baseFiles(helper) })
	writeFiles({ root: made.root, files: editedFiles(helper) })
	return made
}

async function revisedLot(files: Record<string, string> = {}): Promise<string> {
	const { root, lot } = changedLot()
	writeFiles({ root, files })
	const entries = [{ case: CODE_HELPER.file, reason: REASON }]
	await reviseInStation({ root, lot, entries })
	return root
}

function plainPackage(): string {
	const root = createVitestPackage({ files: baseFiles(CODE_HELPER) })
	writeFiles({ root, files: editedFiles(CODE_HELPER) })
	return root
}

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

/** The hashes the ledger's freezes hold `file` at, oldest first. */
function frozenHashes(params: { root: string; file: string }): string[] {
	const path = join(params.root, '.git', 'dialecte-tdd.json')
	if (!existsSync(path)) return []
	const ledger = JSON.parse(readFileSync(path, 'utf8')) as TddLedger
	return ledger.entries
		.filter((entry): entry is TddFreeze => entry.kind === 'freeze')
		.flatMap((freeze) => {
			const hash = freeze.files[params.file]
			return hash === undefined ? [] : [hash]
		})
}

function unfrozenLine(helper: string): string {
	return `unfrozen  ${helper}  a changed test file outside this run depends on it: ${SECOND}`
}

function revisedNote(helper: string): string {
	return `tdd red: still unfrozen, so tdd green refuses: ${helper}; dialecte tdd red with no file named runs every changed test file that depends on them`
}

function unnamedNote(helper: string): string {
	return `tdd red: still unfrozen, so tdd green refuses: ${helper}; no counting revised entry names it, so a run that only keeps its cases never freezes it: in a running test-writer station run dialecte lot revised ${helper} ${REASON_SLOT}, then dialecte tdd red with no file named`
}

const NAMED_RED_LINES = [
	`unchanged  ${FIRST}::a case`,
	unfrozenLine(CODE_HELPER.file),
	`tdd red: 0 red, 1 unchanged, 0 kept, 0 accepted, 0 revised, 0 refused; frozen: ${FIRST}`,
]

const REFUSED_GREEN_LINES = [
	`tdd green: test code changed since the last red run: ${CODE_HELPER.file} - tests are frozen after red; go back to the test station`,
	'if only accepted or unchanged cases depend on such a helper, no red freezes it on its own: dialecte tdd status names its route',
]

const UNNAMED_ROWS: [string, Helper][] = [
	['a code helper no entry names → its line, then the revision and the whole red', CODE_HELPER],
	['a data fixture no entry names → its line, then the revision and the whole red', DATA_HELPER],
]

type QuietRow = { arrange: () => Promise<string>; targets: string[] }

const QUIET_ROWS: [string, QuietRow][] = [
	// guard
	['a whole red of a revised helper → no note', { arrange: () => revisedLot(), targets: [] }],
	// guard
	[
		'a named red holding every dependent of a helper no entry names → no note',
		{ arrange: async () => changedLot().root, targets: [FIRST, SECOND] },
	],
]

describe(
	'a tdd red that names its files and leaves a helper out',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a revised helper with a dependent outside the run → its line, then the note names the whole red last', async () => {
			const root = await revisedLot()

			const red = await tdd({ cwd: root, argv: ['red', FIRST] })

			expect({
				exitCode: red.exitCode,
				lines: red.output.split('\n'),
				frozen: frozenHashes({ root, file: CODE_HELPER.file }),
			}).toEqual({
				exitCode: 0,
				lines: [...NAMED_RED_LINES, revisedNote(CODE_HELPER.file)],
				frozen: [],
			})
		})

		it('the same with --json → the note under the key note', async () => {
			const root = await revisedLot()

			const red = await tdd({ cwd: root, argv: ['red', FIRST, '--json'] })

			expect(JSON.parse(red.output).note).toBe(revisedNote(CODE_HELPER.file))
		})

		it.each(UNNAMED_ROWS)('%s', async (_title, helper) => {
			const { root } = changedLot(helper)

			const red = await tdd({ cwd: root, argv: ['red', FIRST] })

			expect({
				exitCode: red.exitCode,
				lines: red.output.split('\n').filter((line) => !line.startsWith('unchanged ')),
			}).toEqual({
				exitCode: 0,
				lines: [unfrozenLine(helper.file), NAMED_RED_LINES[2], unnamedNote(helper.file)],
			})
		})

		it('outside a lot, a helper with a dependent outside the run → its line alone', async () => {
			const root = plainPackage()

			const red = await tdd({ cwd: root, argv: ['red', FIRST] })

			expect({ exitCode: red.exitCode, lines: red.output.split('\n') }).toEqual({
				exitCode: 0,
				lines: NAMED_RED_LINES,
			})
		})

		it.each(QUIET_ROWS)('%s', async (_title, { arrange, targets }) => {
			const root = await arrange()

			const red = await tdd({ cwd: root, argv: ['red', ...targets] })

			expect({
				exitCode: red.exitCode,
				note: red.output.includes('still unfrozen'),
			}).toEqual({ exitCode: 0, note: false })
		})

		it('a dependent in the run refused, another outside → the helper line, exit 1, no note, no key', async () => {
			const refusedCase = "it('new case', () => { expect(add(1, 1)).toBe(2) })\n"
			const root = await revisedLot({
				[FIRST]: `${testText({ helper: CODE_HELPER, name: 'a case' })}${refusedCase}`,
			})

			const red = await tdd({ cwd: root, argv: ['red', FIRST] })
			const asJson = await tdd({ cwd: root, argv: ['red', FIRST, '--json'] })

			expect({
				exits: [red.exitCode, asJson.exitCode],
				line: red.output.split('\n').includes(unfrozenLine(CODE_HELPER.file)),
				note: red.output.includes('still unfrozen'),
				key: Object.keys(JSON.parse(asJson.output)).includes('note'),
				frozen: frozenHashes({ root, file: CODE_HELPER.file }),
			}).toEqual({ exits: [1, 1], line: true, note: false, key: false, frozen: [] })
		})
	},
)

describe('tdd green refusing a helper', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('a revised helper → its dependents and the whole red named; that red freezes it and green passes', async () => {
		const root = await revisedLot()
		const named = await tdd({ cwd: root, argv: ['red', FIRST] })

		const refused = await tdd({ cwd: root, argv: ['green'] })
		const red = await tdd({ cwd: root, argv: ['red'] })
		const green = await tdd({ cwd: root, argv: ['green'] })

		expect({
			note: named.output.split('\n').at(-1),
			refused: refused.output.split('\n'),
			revised: red.output.split('\n').includes(`revised  ${CODE_HELPER.file}  ${REASON}`),
			frozen: frozenHashes({ root, file: CODE_HELPER.file }),
			exits: [refused.exitCode, red.exitCode, green.exitCode],
		}).toEqual({
			note: revisedNote(CODE_HELPER.file),
			refused: REFUSED_GREEN_LINES,
			revised: true,
			frozen: [hashTestCode({ root, file: CODE_HELPER.file })],
			exits: [1, 0, 0],
		})
	})

	it('the printed route of a helper no entry names → a whole red alone leaves it, the revision then the red freezes it', async () => {
		const { root, lot } = changedLot()
		const whole = await tdd({ cwd: root, argv: ['red'] })
		const frozenByWhole = frozenHashes({ root, file: CODE_HELPER.file })
		const named = await tdd({ cwd: root, argv: ['red', FIRST] })
		const printed = named.output.split('\n').at(-1) ?? ''

		expect({ exitCode: whole.exitCode, frozenByWhole, printed }).toEqual({
			exitCode: 0,
			frozenByWhole: [],
			printed: unnamedNote(CODE_HELPER.file),
		})
		const helper = /run dialecte lot revised (\S+) "<reason>"/.exec(printed)?.[1] ?? ''
		await startTestWriter({ root, lot })
		await reviseEntries({ root, entries: [{ case: helper, reason: REASON }] })

		const red = await tdd({ cwd: root, argv: ['red'] })
		const green = await tdd({ cwd: root, argv: ['green'] })

		expect({
			revised: red.output.split('\n').includes(`revised  ${CODE_HELPER.file}  ${REASON}`),
			last: frozenHashes({ root, file: CODE_HELPER.file }).at(-1),
			exits: [red.exitCode, green.exitCode],
		}).toEqual({
			revised: true,
			last: hashTestCode({ root, file: CODE_HELPER.file }),
			exits: [0, 0],
		})
	})
})
