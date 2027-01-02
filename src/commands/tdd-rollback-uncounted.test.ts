/**
 * A red or a green flagged `rollback` is written but never counted (CR4): the run's line ends `not counted`, its
 * summary counts the receipts not counted and it exits 1, the rollback line is followed by the route of its kind, the
 * case reads as if the receipt were not there, and a flagged green no longer advances the production states. Each case
 * runs real vitest runs on its own scratch package.
 */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	FROZEN_AFTER_RED,
	NO_RED_RECEIPT,
	ROLLBACK_LINE,
	ROLLBACK_NO_GREEN_ROUTE,
	ROLLBACK_UNCOUNTED_ROUTES,
} from '../lib/tdd/tdd.constants.ts'
import { runGate } from './gate.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

import type { TddLedger, TddReceipt } from '../lib/tdd/tdd.types.ts'

const NOW = new Date('2026-12-02T12:00:00.000Z')

/** What a line of a flagged receipt ends with now. */
const NOT_COUNTED_END = 'flags: rollback · not counted (production rolled back)'

const ADD_LABEL = 'src/add.test.ts::add > one plus two → three'
const SUB_LABEL = 'src/sub.test.ts::sub > three minus one → two'

const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const ADD_TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')
const SUB_TEST = [
	"import { sub } from './sub.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('sub', () => {",
	"\tit('three minus one → two', () => { expect(sub(3, 1)).toBe(2) })",
	'})',
	'',
].join('\n')
const SUB_STUB =
	"export function sub(left: number, right: number): number {\n\tthrow new Error('not implemented: sub')\n}\n"
const SUB_IMPLEMENTED =
	'export function sub(left: number, right: number): number {\n\treturn left - right\n}\n'
const MUL_STUB =
	"export function mul(left: number, right: number): number {\n\tthrow new Error('not implemented: mul')\n}\n"
const MUL_TEST = [
	"import { mul } from './mul.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('mul', () => {",
	"\tit('two by three → six', () => { expect(mul(2, 3)).toBe(6) })",
	'})',
	'',
].join('\n')
const DIV_STUB =
	"export function div(left: number, right: number): number {\n\tthrow new Error('not implemented: div')\n}\n"
const DIV_TEST = [
	"import { div } from './div.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('div', () => {",
	"\tit('six by three → two', () => { expect(div(6, 3)).toBe(2) })",
	'})',
	'',
].join('\n')

/** A production file an experiment adds, then removes, then adds again with another content. */
const EXTRA = 'export const EXTRA = 1\n'
const EXTRA_NEW = 'export const EXTRA = 2\n'

/** A helper the green of `add` adds and a refactor drops. */
const HELPER =
	'export function plus(left: number, right: number): number {\n\treturn left + right\n}\n'
const HELPED = `import { plus } from './helper.ts'\nexport function add(left: number, right: number): number {\n\treturn plus(left, right)\n}\n`

/** `tdd` in the package, its receipts dated NOW. */
function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

function readLedger(root: string): TddLedger {
	const path = join(root, '.git', 'dialecte-tdd.json')
	return existsSync(path)
		? (JSON.parse(readFileSync(path, 'utf8')) as TddLedger)
		: { version: 3, entries: [] }
}

/** The receipts of the ledger (its freezes left out), oldest first. */
function receiptsOf(root: string): TddReceipt[] {
	return readLedger(root).entries.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
}

/** The kinds of the receipts written after the first `before` receipts. */
function receiptKindsSince(params: { root: string; before: number }): string[] {
	return receiptsOf(params.root)
		.slice(params.before)
		.map((receipt) => receipt.kind)
}

/** The lines of an output that report a case. */
function caseLines(output: string): string[] {
	return output
		.split('\n')
		.filter((line) => /^(red|refused|green|unchanged|kept|accepted|revised) /.test(line))
}

/** The case lines of an output that name the file `file`. */
function linesOfFile(params: { output: string; file: string }): string[] {
	return caseLines(params.output).filter((line) => line.includes(` ${params.file}::`))
}

/** The rollback line of a run, the route lines after it (one text) and the summary line. */
function tailOf(output: string): { rollback?: string; route: string; summary?: string } {
	const lines = output.split('\n').filter((line) => line !== '')
	const at = lines.findIndex((line) => line.startsWith('rollback: production moved back'))
	return {
		rollback: at < 0 ? undefined : lines[at],
		route: at < 0 ? '' : lines.slice(at + 1, -1).join(' '),
		summary: lines.at(-1),
	}
}

/** The status lines that name the file `file`. */
function statusLinesOf(params: { output: string; file: string }): string[] {
	return params.output.split('\n').filter((line) => line.includes(` ${params.file}::`))
}

/** red of `add` on the stub, then green with `add` implemented and `src/extra.ts` added: the newest state holds extra.ts. */
async function proveAddWithExtra(root: string): Promise<void> {
	writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': ADD_TEST } })
	await tdd({ cwd: root, argv: ['red'] })
	writeFiles({ root, files: { 'src/add.ts': IMPLEMENTED, 'src/extra.ts': EXTRA } })
	await tdd({ cwd: root, argv: ['green'] })
}

/** The states of row 3b, Q: add implemented (green), sub a stub with its red counted, extra.ts present; then P. */
async function redOfSubAtNewestState(root: string): Promise<void> {
	await proveAddWithExtra(root)
	writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })
	await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
}

/** P: extra.ts removed (production put back), sub implemented. */
function moveToPutBackState(root: string): void {
	unlinkSync(join(root, 'src/extra.ts'))
	writeFiles({ root, files: { 'src/sub.ts': SUB_IMPLEMENTED } })
}

describe(
	'tdd green at production put back: not counted',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a green taken at production put back (add.ts back to the stub, sub implemented) proving sub for the first time → the line ends not counted, the summary counts it, exit 1, the rollback line then the green route; status: sub red with the skipped line', async () => {
			const root = createVitestPackage({})
			writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': ADD_TEST } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
			await tdd({ cwd: root, argv: ['green'] })
			writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })
			await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
			writeFiles({ root, files: { 'src/add.ts': STUB, 'src/sub.ts': SUB_IMPLEMENTED } })

			const green = await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })
			const status = await tdd({ cwd: root, argv: ['status'] })
			const tail = tailOf(green.output)

			expect({
				exitCode: green.exitCode,
				cases: caseLines(green.output),
				rollback: tail.rollback,
				rollbackHasSnapshotClause: tail.rollback?.includes('lot delta'),
				routeHasRedRoute: tail.route.includes(ROLLBACK_UNCOUNTED_ROUTES.red),
				routeHasGreenRoute: tail.route.includes(ROLLBACK_UNCOUNTED_ROUTES.green),
				routeHasNoGreenClause: tail.route.includes(ROLLBACK_NO_GREEN_ROUTE),
				summaryCount: tail.summary?.includes(', 1 not counted (rollback)'),
				status: statusLinesOf({ output: status.output, file: 'src/sub.test.ts' }),
			}).toEqual({
				exitCode: 1,
				cases: [`green    ${SUB_LABEL}  ${NOT_COUNTED_END}`],
				rollback: ROLLBACK_LINE.replace('{files}', 'src/add.ts'),
				rollbackHasSnapshotClause: false,
				routeHasRedRoute: false,
				routeHasGreenRoute: true,
				routeHasNoGreenClause: true,
				summaryCount: true,
				status: [
					`red  ${SUB_LABEL}  flags: rollback`,
					`skipped  ${SUB_LABEL}  1 green receipt (production rolled back)`,
				],
			})
		})

		it('--json of a green run with only a receipt flagged rollback → exit 1, refused 0 and notCounted 1', async () => {
			const root = createVitestPackage({})
			writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': ADD_TEST } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
			await tdd({ cwd: root, argv: ['green'] })
			writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })
			await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
			writeFiles({ root, files: { 'src/add.ts': STUB, 'src/sub.ts': SUB_IMPLEMENTED } })

			const green = await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts', '--json'] })
			const report = JSON.parse(green.output) as { refused: number; notCounted?: number }

			expect({
				exitCode: green.exitCode,
				refused: report.refused,
				notCounted: report.notCounted,
			}).toEqual({ exitCode: 1, refused: 0, notCounted: 1 })
		})
	},
)

describe(
	'tdd red with a production file put back: not counted',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a red taken with extra.ts removed (it was added at a green) → recorded flagged, the line ends not counted, exit 1, the rollback line then the red route; the next tdd green refuses the case: no red receipt; status: missing receipt', async () => {
			const root = createVitestPackage({})
			await proveAddWithExtra(root)
			unlinkSync(join(root, 'src/extra.ts'))
			writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })
			const before = receiptsOf(root).length

			const red = await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
			const recorded = receiptsOf(root).slice(before)
			writeFiles({ root, files: { 'src/sub.ts': SUB_IMPLEMENTED } })
			const green = await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })
			const status = await tdd({ cwd: root, argv: ['status'] })
			const tail = tailOf(red.output)

			expect({
				exitCode: red.exitCode,
				cases: caseLines(red.output),
				recorded: recorded.map((receipt) => [receipt.kind, receipt.flags]),
				rollback: tail.rollback,
				rollbackHasSnapshotClause: tail.rollback?.includes('lot delta'),
				routeHasGreenRoute: tail.route.includes(ROLLBACK_UNCOUNTED_ROUTES.green),
				routeHasRedRoute: tail.route.includes(ROLLBACK_UNCOUNTED_ROUTES.red),
				routeHasNoGreenClause: tail.route.includes(ROLLBACK_NO_GREEN_ROUTE),
				routeHasSnapshotClause: tail.route.includes('dialecte lot delta'),
				summaryCount: tail.summary?.includes(', 1 not counted (rollback)'),
				greenRefusal: caseLines(green.output),
				status: statusLinesOf({ output: status.output, file: 'src/sub.test.ts' }),
			}).toEqual({
				exitCode: 1,
				cases: [`red      ${SUB_LABEL}  not-implemented: not implemented: sub  ${NOT_COUNTED_END}`],
				recorded: [['red', ['rollback']]],
				rollback: ROLLBACK_LINE.replace('{files}', 'src/extra.ts'),
				rollbackHasSnapshotClause: false,
				routeHasGreenRoute: false,
				routeHasRedRoute: true,
				routeHasNoGreenClause: true,
				routeHasSnapshotClause: false,
				summaryCount: true,
				greenRefusal: [`refused  ${SUB_LABEL}  ${NO_RED_RECEIPT}`],
				status: [
					`missing receipt  ${SUB_LABEL}  flags: rollback`,
					`skipped  ${SUB_LABEL}  1 red receipt (production rolled back)`,
				],
			})
		})

		it('the red route (a pin): after the put-back, tdd green of the case already green (not flagged), then tdd red of sub → a counted red, no flag', async () => {
			const root = createVitestPackage({})
			await proveAddWithExtra(root)
			unlinkSync(join(root, 'src/extra.ts'))
			writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })

			const green = await tdd({ cwd: root, argv: ['green', 'src/add.test.ts'] })
			const red = await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })

			expect({
				greenExit: green.exitCode,
				green: caseLines(green.output),
				redExit: red.exitCode,
				red: caseLines(red.output),
				redFlagged: red.output.includes('rollback'),
			}).toEqual({
				greenExit: 0,
				green: [`green    ${ADD_LABEL}`],
				redExit: 0,
				red: [`red      ${SUB_LABEL}  not-implemented: not implemented: sub`],
				redFlagged: false,
			})
		})
	},
)

describe(
	'a flagged green does not advance the production states',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it("sub's red counted at the newest state, extra.ts removed and sub implemented: tdd green of sub twice → both flagged and not counted; tdd green of add → unflagged, advancing; tdd green of sub again → counted", async () => {
			const root = createVitestPackage({})
			await redOfSubAtNewestState(root)
			moveToPutBackState(root)

			const first = await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })
			const second = await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })
			const advancing = await tdd({ cwd: root, argv: ['green', 'src/add.test.ts'] })
			const counted = await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })

			expect({
				first: [first.exitCode, caseLines(first.output)],
				second: [second.exitCode, caseLines(second.output)],
				advancing: [advancing.exitCode, caseLines(advancing.output)],
				counted: [counted.exitCode, caseLines(counted.output)],
				countedHasRollback: counted.output.includes('rollback'),
				advancingHasRollbackLine: advancing.output.includes('rollback'),
			}).toEqual({
				first: [1, [`green    ${SUB_LABEL}  ${NOT_COUNTED_END}`]],
				second: [1, [`green    ${SUB_LABEL}  ${NOT_COUNTED_END}`]],
				advancing: [0, [`green    ${ADD_LABEL}`]],
				counted: [0, [`green    ${SUB_LABEL}`]],
				countedHasRollback: false,
				advancingHasRollbackLine: false,
			})
		})

		it('one run with sub never green and add green before, a file put back → only sub flagged and not counted, add counted, the rollback line and the green route; the same tdd green again → sub counted, no flag', async () => {
			const root = createVitestPackage({})
			writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': ADD_TEST } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFiles({ root, files: { 'src/add.ts': HELPED, 'src/helper.ts': HELPER } })
			await tdd({ cwd: root, argv: ['green'] })
			writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })
			await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
			unlinkSync(join(root, 'src/helper.ts'))
			writeFiles({ root, files: { 'src/add.ts': IMPLEMENTED, 'src/sub.ts': SUB_IMPLEMENTED } })

			const first = await tdd({ cwd: root, argv: ['green'] })
			const second = await tdd({ cwd: root, argv: ['green'] })
			const tail = tailOf(first.output)

			expect({
				firstExit: first.exitCode,
				first: caseLines(first.output),
				rollback: tail.rollback,
				routeHasGreenRoute: tail.route.includes(ROLLBACK_UNCOUNTED_ROUTES.green),
				secondExit: second.exitCode,
				second: linesOfFile({ output: second.output, file: 'src/sub.test.ts' }),
				secondHasRollback: second.output.includes('rollback'),
			}).toEqual({
				firstExit: 1,
				first: [`green    ${ADD_LABEL}`, `green    ${SUB_LABEL}  ${NOT_COUNTED_END}`],
				rollback: ROLLBACK_LINE.replace('{files}', 'src/helper.ts'),
				routeHasGreenRoute: true,
				secondExit: 0,
				second: [`green    ${SUB_LABEL}`],
				secondHasRollback: false,
			})
		})

		it('a state revisited (R: add and sub implemented, extra.ts present): a red of mul counted at R, extra.ts removed and a green of sub (never green: flagged, no advance), extra.ts restored → a red of div is not refused, not flagged, the guards pass', async () => {
			const root = createVitestPackage({})
			writeFiles({
				root,
				files: {
					'src/add.ts': STUB,
					'src/sub.ts': SUB_STUB,
					'src/mul.ts': MUL_STUB,
					'src/div.ts': DIV_STUB,
					'src/extra.ts': EXTRA,
					'src/add.test.ts': ADD_TEST,
					'src/sub.test.ts': SUB_TEST,
				},
			})
			await tdd({ cwd: root, argv: ['red'] })
			writeFiles({ root, files: { 'src/add.ts': IMPLEMENTED, 'src/sub.ts': SUB_IMPLEMENTED } })
			await tdd({ cwd: root, argv: ['green', 'src/add.test.ts'] })
			writeFiles({ root, files: { 'src/mul.test.ts': MUL_TEST } })
			const mul = await tdd({ cwd: root, argv: ['red', 'src/mul.test.ts'] })
			unlinkSync(join(root, 'src/extra.ts'))
			const sub = await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })
			writeFiles({ root, files: { 'src/extra.ts': EXTRA, 'src/div.test.ts': DIV_TEST } })
			const before = receiptsOf(root).length

			const div = await tdd({ cwd: root, argv: ['red', 'src/div.test.ts'] })

			expect({
				mul: caseLines(mul.output),
				sub: caseLines(sub.output),
				div: [div.exitCode, caseLines(div.output)],
				divFlagged: div.output.includes('rollback'),
				recorded: receiptKindsSince({ root, before }),
			}).toEqual({
				mul: [
					`red      src/mul.test.ts::mul > two by three → six  not-implemented: not implemented: mul`,
				],
				sub: [`green    ${SUB_LABEL}  ${NOT_COUNTED_END}`],
				div: [
					0,
					[
						`red      src/div.test.ts::div > six by three → two  not-implemented: not implemented: div`,
					],
				],
				divFlagged: false,
				recorded: ['red'],
			})
		})

		it("a red after a green, sub's test bent to fail at the production of its two flagged greens → recorded flagged red after green and rollback (extra.ts still moved back), not counted, not refused by the guards", async () => {
			const root = createVitestPackage({})
			await redOfSubAtNewestState(root)
			moveToPutBackState(root)
			await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })
			await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })
			writeFileSync(join(root, 'src/sub.test.ts'), SUB_TEST.replace('toBe(2)', 'toBe(3)'))
			const before = receiptsOf(root).length

			const red = await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
			const recorded = receiptsOf(root).slice(before)

			expect({
				exitCode: red.exitCode,
				refused: red.output.includes('red refused'),
				recorded: recorded.map((receipt) => [receipt.kind, [...(receipt.flags ?? [])].sort()]),
				notCounted: red.output.includes('· not counted (production rolled back)'),
			}).toEqual({
				exitCode: 1,
				refused: false,
				recorded: [['red', ['red after green', 'rollback']]],
				notCounted: true,
			})
		})

		it('the no-green corner: a file the lot added at a counted state, then deleted, add implemented → tdd red of sub and tdd green of add both flagged and not counted, the rollback line naming the file and the no-green clause printed word for word; extra.ts given a new content → add counted; extra.ts deleted again → add unflagged; tdd red of sub counted, no flag', async () => {
			const root = createVitestPackage({})
			writeFiles({
				root,
				files: {
					'src/add.ts': STUB,
					'src/sub.ts': SUB_STUB,
					'src/extra.ts': EXTRA,
					'src/add.test.ts': ADD_TEST,
				},
			})
			await tdd({ cwd: root, argv: ['red', 'src/add.test.ts'] })
			unlinkSync(join(root, 'src/extra.ts'))
			writeFiles({ root, files: { 'src/add.ts': IMPLEMENTED, 'src/sub.test.ts': SUB_TEST } })

			const redSub = await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
			const greenFlagged = await tdd({ cwd: root, argv: ['green', 'src/add.test.ts'] })
			writeFiles({ root, files: { 'src/extra.ts': EXTRA_NEW } })
			const greenNew = await tdd({ cwd: root, argv: ['green', 'src/add.test.ts'] })
			unlinkSync(join(root, 'src/extra.ts'))
			const greenAgain = await tdd({ cwd: root, argv: ['green', 'src/add.test.ts'] })
			const redCounted = await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })

			expect({
				redSub: [redSub.exitCode, caseLines(redSub.output)],
				redSubRollback: tailOf(redSub.output).rollback,
				redSubClause: tailOf(redSub.output).route.includes(ROLLBACK_NO_GREEN_ROUTE),
				redSubClauseLiteral: redSub.output.includes(
					"with no case green yet that passes here: leave production as it is; in a lot, a person voids the red of each case whose receipts were taken at the later code, from its package's folder in the main checkout (lot voided '<file>::<case>' <reason> --by <person> --lot <lot>), then run tdd red again; a voided case needs a new red and its green, or a person's signature; for a package that is new in the lot there is no way yet: a person cannot sign for it from the main checkout",
				),
				greenFlagged: [greenFlagged.exitCode, caseLines(greenFlagged.output)],
				greenFlaggedClause: tailOf(greenFlagged.output).route.includes(ROLLBACK_NO_GREEN_ROUTE),
				greenNew: [greenNew.exitCode, caseLines(greenNew.output)],
				greenAgain: [greenAgain.exitCode, caseLines(greenAgain.output)],
				redCounted: [redCounted.exitCode, caseLines(redCounted.output)],
			}).toEqual({
				redSub: [
					1,
					[`red      ${SUB_LABEL}  not-implemented: not implemented: sub  ${NOT_COUNTED_END}`],
				],
				redSubRollback: ROLLBACK_LINE.replace('{files}', 'src/extra.ts'),
				redSubClause: true,
				redSubClauseLiteral: true,
				greenFlagged: [1, [`green    ${ADD_LABEL}  ${NOT_COUNTED_END}`]],
				greenFlaggedClause: true,
				greenNew: [0, [`green    ${ADD_LABEL}`]],
				greenAgain: [0, [`green    ${ADD_LABEL}`]],
				redCounted: [0, [`red      ${SUB_LABEL}  not-implemented: not implemented: sub`]],
			})
		})
	},
)

describe(
	'a case with an older counted proof at another case hash, then a flagged red',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it("sub's counted red at the newest state, extra.ts removed (sub still a stub), sub's test edited and still failing → the red flagged and skipped; status: test edited after red with the skipped line; tdd green of sub refused: frozen after red", async () => {
			const root = createVitestPackage({})
			await redOfSubAtNewestState(root)
			unlinkSync(join(root, 'src/extra.ts'))
			writeFileSync(join(root, 'src/sub.test.ts'), SUB_TEST.replace('toBe(2)', 'toEqual(2)'))

			const red = await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
			const status = await tdd({ cwd: root, argv: ['status'] })
			writeFiles({ root, files: { 'src/sub.ts': SUB_IMPLEMENTED } })
			const green = await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })

			expect({
				red: [red.exitCode, caseLines(red.output)],
				status: statusLinesOf({ output: status.output, file: 'src/sub.test.ts' }),
				green: caseLines(green.output).map((line) => line.includes(FROZEN_AFTER_RED)),
			}).toEqual({
				red: [
					1,
					[`red      ${SUB_LABEL}  not-implemented: not implemented: sub  ${NOT_COUNTED_END}`],
				],
				status: [
					`test edited after red  ${SUB_LABEL}  flags: rollback`,
					`skipped  ${SUB_LABEL}  1 red receipt (production rolled back)`,
				],
				green: [true],
			})
		})
	},
)

describe(
	'gate --fast over a case resting on a flagged red',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('two open cases, one resting on a red flagged rollback, one a plain red without a green → the tdd step fails, its reason ends 1 of 2 rest on a rollback (receipts not counted); the skipped line names the first', async () => {
			const root = createVitestPackage({
				dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
			})
			writeFiles({
				root,
				files: {
					'src/add.ts': STUB,
					'src/extra.ts': EXTRA,
					'src/add.test.ts': ADD_TEST,
					'src/sub.ts': SUB_STUB,
				},
			})
			await tdd({ cwd: root, argv: ['red', 'src/add.test.ts'] })
			writeFiles({ root, files: { 'src/sub.test.ts': SUB_TEST } })
			await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
			unlinkSync(join(root, 'src/extra.ts'))
			writeFileSync(join(root, 'src/add.test.ts'), ADD_TEST.replace('toBe(3)', 'toEqual(3)'))
			await tdd({ cwd: root, argv: ['red', 'src/add.test.ts'] })

			const result = await runGate({ cwd: root, argv: ['--declare', 'src/'] })
			const reason = result.output.split('\n').find((line) => line.startsWith('FAIL  tdd  '))

			expect({
				exitCode: result.exitCode,
				reason: reason?.endsWith('; 1 of 2 rest on a rollback (receipts not counted)'),
				skipped: result.output.includes(
					`skipped  ${ADD_LABEL}  1 red receipt (production rolled back)`,
				),
				subSkipped: result.output.includes(`skipped  ${SUB_LABEL}`),
			}).toEqual({ exitCode: 1, reason: true, skipped: true, subSkipped: false })
		})
	},
)

describe(
	'red after green reads the receipt before a skipped one',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('red, green, then an accepted receipt skipped as proven, the test bent to fail at the same production → flagged red after green (a pin: today the skipped accepted receipt is not the prior)', async () => {
			const root = createVitestPackage({})
			writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': ADD_TEST } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
			await tdd({ cwd: root, argv: ['green'] })
			const ledger = readLedger(root)
			const green = receiptsOf(root)
				.filter((receipt) => receipt.kind === 'green')
				.at(-1)
			if (green === undefined) throw new Error('no green receipt')
			writeFileSync(
				join(root, '.git', 'dialecte-tdd.json'),
				`${JSON.stringify({ ...ledger, entries: [...ledger.entries, { ...green, kind: 'accepted' }] })}\n`,
			)
			writeFiles({
				root,
				files: {
					'.dialecte/lot.json': JSON.stringify({
						accept: [{ case: ADD_LABEL, reason: 'add answers it already' }],
					}),
					'src/add.test.ts': ADD_TEST.replace('toBe(3)', 'toBe(4)'),
				},
			})

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect(caseLines(red.output)).toEqual([
				expect.stringMatching(/^red {6}src\/add\.test\.ts::.*flags: red after green$/),
			])
		})
	},
)
