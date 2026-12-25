/**
 * `tdd red` refuses a red taken on production that went back on the lot's greens (LEH-SKW A3), before any receipt is
 * written: (1) the whole production state is one the ledger holds, left later by a green at another state (the lot
 * base's production counting from the first receipt); (2) a guard case - a case whose last proof receipt is `green` or
 * `kept`, at its current case hash, its test code as frozen - fails in the red's run and again alone. A guard case
 * failing once then passing alone lets the run go on with a `(flaky?)` line. An edited case is no guard; a revised but
 * unchanged one is. `red after green` stays a flag; a red at the newest state is taken. Guard cases outside the red's
 * own runner call run in one separate call of the same `tdd red`; when the production state hash read after it differs
 * from the one read at the start, the whole run is refused with one `refused` entry and nothing else (station decision
 * D11). Each case runs real vitest runs on its own scratch package.
 */
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { appendLotEvents } from '../../test/lot-report-workspace.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import { writeProofKindLot } from '../../test/proof-kind-fixture.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { VITEST_FOLDER } from '../../test/scratch-vitest-package.constants.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { stationMove, timeAtSecond } from '../../test/station-records-workspace.ts'
import { TDO_GUARD_ROUTE, TDO_WHOLE_STATE_ROUTE } from '../../test/tdo-rollback-routes.constants.ts'
import { routePatternOf } from '../../test/tdo-rollback-routes.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { ROLLBACK_REFUSALS } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { TddLedger, TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-11-27T12:00:00.000Z')

/**
 * A working store lot whose worktree (its identity names the scratch repository) is a vitest package: the package
 * committed, the cli's vitest linked in, `.dialecte/lot` linking the worktree to the lot folder (the lot's store is
 * reachable from tdd, so a revision's store line and its station run are read).
 */
function lotVitestPackage(): { root: string; lot: StationLot } {
	const lot = createStationLot({ repositoryIsWorktree: true })
	const root = lot.cwd
	writeFiles({
		root,
		files: {
			'package.json': `${JSON.stringify({ name: 'demo', type: 'module', devDependencies: { vitest: '^4.1.8' } }, null, '\t')}\n`,
			'.gitignore': 'node_modules\n.dialecte/\n',
		},
	})
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a vitest package'] })
	mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true })
	symlinkSync(VITEST_FOLDER, join(root, 'node_modules', 'vitest'))
	symlinkSync(join('..', 'vitest', 'vitest.mjs'), join(root, 'node_modules', '.bin', 'vitest'))
	mkdirSync(join(root, '.dialecte'), { recursive: true })
	symlinkSync(lot.lotFolder, join(root, '.dialecte', 'lot'))
	return { root, lot }
}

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

/** The kinds of the ledger entries a run wrote after `before` entries: a refused run writes its one refusal only. */
function recordedSince(params: { root: string; before: number }): string[] {
	return readLedger(params.root)
		.entries.slice(params.before)
		.map((entry) => entry.kind)
}

/** Whether a refusal line of the run names the case `name` in any file (a moved or gone case under another path). */
function namesCase(params: { output: string; name: string }): boolean {
	return new RegExp(`red refused: [^\\n]*${escapeRegExp(params.name)}`).test(params.output)
}

/** The receipts `<kind> <name>` written after `before` entries (freezes left out). */
function receiptsSince(params: { root: string; before: number }): string[] {
	return readLedger(params.root)
		.entries.slice(params.before)
		.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
		.map((receipt) => `${receipt.kind} ${receipt.name}`)
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A case named as a line names it: `<file>::<name>`, the file part allowed to be left out. */
function casePattern(params: { file: string; name: string }): string {
	return `(${escapeRegExp(params.file)}::)?${escapeRegExp(params.name)}`
}

/** The whole-state refusal line (check 1), the time left open. */
function wholeStateLine(params: { file: string; name: string }): RegExp {
	return new RegExp(
		`red refused: production is back at a state the lot left at .+ after the green of ${casePattern(params)} \\(rollback\\)$`,
		'm',
	)
}

/** The guard-case refusal line (check 2), the time left open. */
function guardLine(params: { file: string; name: string }): RegExp {
	return new RegExp(
		`red refused: ${casePattern(params)}, green at [^,]+, fails at this production: production went back on a green$`,
		'm',
	)
}

/** The refusal of a red whose production moved while its guard cases ran (LEH-SKW station decision D11). */
const PRODUCTION_MOVED_REFUSAL =
	'red refused: production changed while the guard cases ran; run tdd red again'

/** The line of a guard case that failed in the run and passed alone. */
function flakyLine(params: { file: string; name: string }): RegExp {
	return new RegExp(`${casePattern(params)} failed once, passed alone \\(flaky\\?\\)$`, 'm')
}

/** What a whole-state refusal line starts with, up to its first placeholder. */
const WHOLE_STATE_LEAD = ROLLBACK_REFUSALS.wholeState.split('{')[0]

/** The route of a whole-state refusal and the route of a guard refusal (design TDO-1 D2). */
const WHOLE_STATE_ROUTE = routePatternOf(TDO_WHOLE_STATE_ROUTE)
const GUARD_ROUTE = routePatternOf(TDO_GUARD_ROUTE)

/** The route of the refusal an output holds: a whole-state refusal takes only its route, a guard refusal only its own. */
function routeOf(output: string): RegExp {
	return output.split('\n').some((line) => line.startsWith(WHOLE_STATE_LEAD))
		? WHOLE_STATE_ROUTE
		: GUARD_ROUTE
}

const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"

const IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** The implementation one byte off (`-` for `+`): production moved back on add's green. */
const ONE_BYTE_OFF =
	'export function add(left: number, right: number): number {\n\treturn left - right\n}\n'

const SUB_STUB =
	"export function sub(left: number, right: number): number {\n\tthrow new Error('not implemented: sub')\n}\n"

const SUB_IMPLEMENTED =
	'export function sub(left: number, right: number): number {\n\treturn left - right\n}\n'

/** `sub` one byte off. */
const SUB_ONE_BYTE_OFF =
	'export function sub(left: number, right: number): number {\n\treturn left + right\n}\n'

const MUL_STUB =
	"export function mul(left: number, right: number): number {\n\tthrow new Error('not implemented: mul')\n}\n"

/** A test file of `add` holding the given `it(...)` lines, importing `imports` from `./add.ts`. */
function addTest(params: { cases: string[]; imports?: string; head?: string[] }): string {
	return [
		`import { ${params.imports ?? 'add'} } from './add.ts'`,
		"import { afterEach, describe, expect, it, vi } from 'vitest'",
		...(params.head ?? []),
		"describe('add', () => {",
		...params.cases.map((line) => `\t${line}`),
		'})',
		'',
	].join('\n')
}

const ADD_CASE = "it('one plus two → three', () => { expect(add(1, 2)).toBe(3) })"
const ADD_TEST = addTest({ cases: [ADD_CASE] })
const ADD = { file: 'src/add.test.ts', name: 'add > one plus two → three' }

/** A second test file of `add`, holding one new case failing on the stub. */
const ADD_MORE_TEST = addTest({
	cases: ["it('two plus two → four', () => { expect(add(2, 2)).toBe(4) })"],
})

const SUB_TEST = [
	"import { sub } from './sub.ts'",
	"import { afterEach, describe, expect, it, vi } from 'vitest'",
	"describe('sub', () => {",
	"\tit('three minus one → two', () => { expect(sub(3, 1)).toBe(2) })",
	'})',
	'',
].join('\n')
const SUB = { file: 'src/sub.test.ts', name: 'sub > three minus one → two' }

/** A second test file of `sub`, holding one new case failing on the stub. */
const SUB_MORE_TEST = SUB_TEST.replace(
	"'three minus one → two'",
	"'five minus two → three'",
).replace('sub(3, 1)).toBe(2)', 'sub(5, 2)).toBe(3)')

const MUL_TEST = [
	"import { mul } from './mul.ts'",
	"import { afterEach, describe, expect, it, vi } from 'vitest'",
	"describe('mul', () => {",
	"\tit('two by three → six', () => { expect(mul(2, 3)).toBe(6) })",
	'})',
	'',
].join('\n')

/** red on the stub, then green on the implementation of `add`. */
async function proveAdd(root: string): Promise<void> {
	writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': ADD_TEST } })
	await tdd({ cwd: root, argv: ['red'] })
	writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
	await tdd({ cwd: root, argv: ['green'] })
}

/** A refused run as a case compares it: its exit, whether the line and the route are printed, what it recorded. */
function refusedRun(params: {
	result: { exitCode: number; output: string }
	line: RegExp
	recorded: string[]
}): { exitCode: number; refusalLine: boolean; route: boolean; recorded: string[] } {
	return {
		exitCode: params.result.exitCode,
		refusalLine: params.line.test(params.result.output),
		route: routeOf(params.result.output).test(params.result.output),
		recorded: params.recorded,
	}
}

/** A refused run: exit 1, its line and its route printed, one `refused` entry and nothing else recorded. */
const REFUSED = { exitCode: 1, refusalLine: true, route: true, recorded: ['refused'] }

/**
 * The bound of one case here: up to six `tdd` runs, each a vitest run (a few seconds, far more on a loaded machine),
 * plus under the guard a second runner call for the failing guard cases. HELPER_SCENARIO_TIMEOUT is sized for the
 * suite's scenarios of three or four runs; twice it leaves wide slack for six runs and the guard's re-runs.
 */
const ROLLBACK_SCENARIO_TIMEOUT = 2 * HELPER_SCENARIO_TIMEOUT

/** `add` and `sub` red on their stubs, then green on their implementations, `extra` files written with them. */
async function proveAddAndSub(params: {
	root: string
	extra?: Record<string, string>
	addTestText?: string
}): Promise<void> {
	const { root } = params
	writeFiles({
		root,
		files: {
			'src/add.ts': STUB,
			'src/add.test.ts': params.addTestText ?? ADD_TEST,
			'src/sub.ts': SUB_STUB,
			'src/sub.test.ts': SUB_TEST,
			...params.extra,
		},
	})
	await tdd({ cwd: root, argv: ['red'] })
	writeFiles({ root, files: { 'src/add.ts': IMPLEMENTED, 'src/sub.ts': SUB_IMPLEMENTED } })
	await tdd({ cwd: root, argv: ['green'] })
}

describe('tdd red: a whole-state return is refused', { timeout: ROLLBACK_SCENARIO_TIMEOUT }, () => {
	it('red on the stub, green on the implementation, then the stub back and a new test file -> refused (rollback), the route printed, nothing recorded', async () => {
		const root = createVitestPackage({})
		await proveAdd(root)
		writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add-more.test.ts': ADD_MORE_TEST } })
		const before = readLedger(root).entries.length

		const red = await tdd({ cwd: root, argv: ['red'] })

		expect(
			refusedRun({
				result: red,
				line: wholeStateLine(ADD),
				recorded: recordedSince({ root, before }),
			}),
		).toEqual(REFUSED)
	})

	it("a return to the lot base's production (its first red at another state) -> refused (rollback), nothing recorded", async () => {
		const root = createVitestPackage({ files: { 'src/add.ts': STUB } })
		writeFiles({
			root,
			files: { 'src/add.test.ts': ADD_TEST, 'src/extra.ts': 'export const EXTRA = 1\n' },
		})
		await tdd({ cwd: root, argv: ['red'] })
		writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
		await tdd({ cwd: root, argv: ['green'] })
		unlinkSync(join(root, 'src/extra.ts'))
		writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add-more.test.ts': ADD_MORE_TEST } })
		const before = readLedger(root).entries.length

		const red = await tdd({ cwd: root, argv: ['red'] })

		expect(
			refusedRun({
				result: red,
				line: wholeStateLine(ADD),
				recorded: recordedSince({ root, before }),
			}),
		).toEqual(REFUSED)
	})

	it('the newest state: two greens, a red at the last one taken (recorded); then the state before the last green back -> refused (rollback)', async () => {
		const root = createVitestPackage({})
		await proveAdd(root)
		writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })
		await tdd({ cwd: root, argv: ['red', 'src/sub.test.ts'] })
		writeFileSync(join(root, 'src/sub.ts'), SUB_IMPLEMENTED)
		await tdd({ cwd: root, argv: ['green', 'src/sub.test.ts'] })
		writeFiles({
			root,
			files: {
				'src/add-wrong.test.ts': addTest({
					cases: ["it('one plus one → three', () => { expect(add(1, 1)).toBe(3) })"],
				}),
			},
		})
		const beforeNewest = readLedger(root).entries.length

		const newest = await tdd({ cwd: root, argv: ['red', 'src/add-wrong.test.ts'] })
		const newestReceipts = receiptsSince({ root, before: beforeNewest })
		writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub-more.test.ts': SUB_MORE_TEST } })
		const beforeBack = readLedger(root).entries.length
		const back = await tdd({ cwd: root, argv: ['red', 'src/sub-more.test.ts'] })

		expect({ newest: newest.exitCode, newestReceipts }).toEqual({
			newest: 0,
			newestReceipts: ['red add > one plus one → three'],
		})
		expect(
			refusedRun({
				result: back,
				line: wholeStateLine(SUB),
				recorded: recordedSince({ root, before: beforeBack }),
			}),
		).toEqual(REFUSED)
	})

	it('red after green stays a flag (recorded, exit 0); then production back to the stub with a new test -> refused (rollback)', async () => {
		const root = createVitestPackage({})
		await proveAdd(root)
		writeFileSync(join(root, 'src/add.test.ts'), ADD_TEST.replace('toBe(3)', 'toBe(4)'))

		const beforeFlagged = readLedger(root).entries.length
		const flagged = await tdd({ cwd: root, argv: ['red'] })
		const flaggedReceipts = readLedger(root)
			.entries.slice(beforeFlagged)
			.filter((entry): entry is TddReceipt => entry.kind === 'red')
			.map((receipt) => ({ name: receipt.name, flags: receipt.flags }))
		writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add-more.test.ts': ADD_MORE_TEST } })
		const before = readLedger(root).entries.length
		const back = await tdd({ cwd: root, argv: ['red', 'src/add-more.test.ts'] })

		expect({
			exitCode: flagged.exitCode,
			flagged: flagged.output.includes('flags: red after green'),
			flaggedReceipts,
		}).toEqual({
			exitCode: 0,
			flagged: true,
			flaggedReceipts: [{ name: ADD.name, flags: expect.arrayContaining(['red after green']) }],
		})
		expect(
			refusedRun({
				result: back,
				line: wholeStateLine(ADD),
				recorded: recordedSince({ root, before }),
			}),
		).toEqual(REFUSED)
	})
})

describe(
	'tdd red: a green case failing at this production is refused',
	{ timeout: ROLLBACK_SCENARIO_TIMEOUT },
	() => {
		it('add green, its implementation one byte off and a new sub test -> refused naming the add case, the route printed, no receipt for sub', async () => {
			const root = createVitestPackage({})
			await proveAdd(root)
			writeFiles({
				root,
				files: { 'src/add.ts': ONE_BYTE_OFF, 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST },
			})
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect(
				refusedRun({
					result: red,
					line: guardLine(ADD),
					recorded: recordedSince({ root, before }),
				}),
			).toEqual(REFUSED)
		})

		it('a guard case failing once then passing alone -> the run goes on: the (flaky?) line, the new sub case red and recorded', async () => {
			const root = createVitestPackage({})
			const marker = join(temporaryFolder('dialecte-rollback-flaky-'), 'fail-once')
			const flakyTest = addTest({
				imports: 'add',
				head: [
					"import { existsSync, unlinkSync } from 'node:fs'",
					`const MARKER = ${JSON.stringify(marker)}`,
				],
				cases: [
					"it('one plus two → three', () => { const once = existsSync(MARKER); if (once) unlinkSync(MARKER); expect(once ? 0 : add(1, 2)).toBe(3) })",
				],
			})
			writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': flakyTest } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
			await tdd({ cwd: root, argv: ['green'] })
			writeFileSync(marker, '')
			writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				flaky: flakyLine(ADD).test(red.output),
				receipts: receiptsSince({ root, before }),
			}).toEqual({ exitCode: 0, flaky: true, receipts: [`red ${SUB.name}`] })
		})

		it("a guard case outside the red's files changing production while it runs (it writes src/extra.ts) -> the whole run refused: production changed while the guard cases ran, no red or green receipt for the run's cases", async () => {
			const root = createVitestPackage({})
			const marker = join(temporaryFolder('dialecte-rollback-writer-'), 'write-once')
			const writerTest = addTest({
				imports: 'add',
				head: [
					"import { existsSync, unlinkSync, writeFileSync } from 'node:fs'",
					`const MARKER = ${JSON.stringify(marker)}`,
					`const EXTRA = ${JSON.stringify(join(root, 'src/extra.ts'))}`,
				],
				cases: [
					"it('one plus two → three', () => { if (existsSync(MARKER)) { unlinkSync(MARKER); writeFileSync(EXTRA, 'export const EXTRA = 1\\n') } expect(add(1, 2)).toBe(3) })",
				],
			})
			writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': writerTest } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
			await tdd({ cwd: root, argv: ['green'] })
			writeFileSync(marker, '')
			writeFiles({ root, files: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST } })
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red', SUB.file] })

			expect({
				exitCode: red.exitCode,
				refusalLine: new RegExp(`^${escapeRegExp(PRODUCTION_MOVED_REFUSAL)}`, 'm').test(red.output),
				recorded: recordedSince({ root, before }),
				guardRan: existsSync(join(root, 'src/extra.ts')),
			}).toEqual({ exitCode: 1, refusalLine: true, recorded: ['refused'], guardRan: true })
		})

		it('a kept case (its receipt kept with a flag) still guards: its implementation one byte off and a new mul test -> refused naming it', async () => {
			const root = createVitestPackage({})
			const withSub = addTest({ imports: 'add, sub', cases: [ADD_CASE] })
			writeFiles({ root, files: { 'src/add.ts': STUB + SUB_STUB, 'src/add.test.ts': withSub } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED + SUB_STUB)
			await tdd({ cwd: root, argv: ['green'] })
			writeFileSync(
				join(root, 'src/add.test.ts'),
				addTest({
					imports: 'add, sub',
					cases: [ADD_CASE, "it('three minus one → two', () => { expect(sub(3, 1)).toBe(2) })"],
				}),
			)
			const beforeKept = readLedger(root).entries.length
			await tdd({ cwd: root, argv: ['red'] })
			const keptReceipts = receiptsSince({ root, before: beforeKept })
			writeFiles({
				root,
				files: {
					'src/add.ts': ONE_BYTE_OFF + SUB_STUB,
					'src/mul.ts': MUL_STUB,
					'src/mul.test.ts': MUL_TEST,
				},
			})
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red', 'src/mul.test.ts'] })

			expect(keptReceipts).toContain(`kept ${ADD.name}`)
			expect(
				refusedRun({
					result: red,
					line: guardLine(ADD),
					recorded: recordedSince({ root, before }),
				}),
			).toEqual(REFUSED)
		})

		it('a revised entry naming an unchanged green case, with its store line and its test-writer run, does not take it out: its implementation one byte off and a new sub test -> refused naming it', async () => {
			const { root, lot } = lotVitestPackage()
			await proveAdd(root)
			expect(receiptsSince({ root, before: 0 })).toEqual([`red ${ADD.name}`, `green ${ADD.name}`])
			const reason = 'a helper renamed'
			appendLotEvents({
				lot,
				events: stationMove({ lot, station: 'test-writer', step: 2, start: 100, end: null }),
			})
			appendFileSync(
				join(lot.lotFolder, 'revisions.jsonl'),
				`${JSON.stringify({ entry: ADD.file, reason, at: timeAtSecond(101), station: { start: timeAtSecond(100) } })}\n`,
			)
			writeProofKindLot({ root, revised: [{ case: ADD.file, reason }] })
			writeFiles({
				root,
				files: { 'src/add.ts': ONE_BYTE_OFF, 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST },
			})
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect(
				refusedRun({
					result: red,
					line: guardLine(ADD),
					recorded: recordedSince({ root, before }),
				}),
			).toEqual(REFUSED)
		})

		it('an edited case is no guard: add edited and broken, sub (unchanged, green) broken -> refused naming sub, never add', async () => {
			const root = createVitestPackage({})
			await proveAddAndSub({ root })
			writeFiles({
				root,
				files: {
					'src/add.ts': ONE_BYTE_OFF,
					'src/add.test.ts': ADD_TEST.replace('toBe(3)', 'toEqual(3)'),
					'src/sub.ts': SUB_ONE_BYTE_OFF,
				},
			})
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				...refusedRun({
					result: red,
					line: guardLine(SUB),
					recorded: recordedSince({ root, before }),
				}),
				namesAdd: guardLine(ADD).test(red.output),
			}).toEqual({ ...REFUSED, namesAdd: false })
		})

		it('a green case whose helper changed since its receipt is no guard: the helper edited, add and sub broken -> refused naming sub, never add', async () => {
			const root = createVitestPackage({})
			await proveAddAndSub({
				root,
				extra: { 'test/expected.ts': 'export const THREE = 3\n' },
				addTestText: addTest({
					head: ["import { THREE } from '../test/expected.ts'"],
					cases: ["it('one plus two → three', () => { expect(add(1, 2)).toBe(THREE) })"],
				}),
			})
			writeFiles({
				root,
				files: {
					'test/expected.ts': 'export const THREE = 3\nexport const FOUR = 4\n',
					'src/add.ts': ONE_BYTE_OFF,
					'src/sub.ts': SUB_ONE_BYTE_OFF,
				},
			})
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				...refusedRun({
					result: red,
					line: guardLine(SUB),
					recorded: recordedSince({ root, before }),
				}),
				namesAdd: namesCase({ output: red.output, name: ADD.name }),
			}).toEqual({ ...REFUSED, namesAdd: false })
		})

		it('a green case gone (its file deleted, a gone entry) is no guard: add and sub broken -> refused naming sub, never add', async () => {
			const root = createVitestPackage({})
			await proveAddAndSub({ root })
			unlinkSync(join(root, ADD.file))
			writeFiles({
				root,
				files: {
					'.dialecte/lot.json': JSON.stringify({
						gone: [{ file: ADD.file, reason: 'merged into another suite' }],
					}),
					'src/add.ts': ONE_BYTE_OFF,
					'src/sub.ts': SUB_ONE_BYTE_OFF,
				},
			})
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				...refusedRun({
					result: red,
					line: guardLine(SUB),
					recorded: recordedSince({ root, before }),
				}),
				namesAdd: namesCase({ output: red.output, name: ADD.name }),
			}).toEqual({ ...REFUSED, namesAdd: false })
		})

		it('a green case moved (its file renamed, a moved entry) is no guard: add and sub broken -> refused naming sub, never add', async () => {
			const root = createVitestPackage({})
			await proveAddAndSub({ root })
			unlinkSync(join(root, ADD.file))
			writeFiles({
				root,
				files: {
					'src/add-moved.test.ts': ADD_TEST,
					'.dialecte/lot.json': JSON.stringify({
						moved: [{ from: ADD.file, to: 'src/add-moved.test.ts', reason: 'a rename' }],
					}),
					'src/add.ts': ONE_BYTE_OFF,
					'src/sub.ts': SUB_ONE_BYTE_OFF,
				},
			})
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				...refusedRun({
					result: red,
					line: guardLine(SUB),
					recorded: recordedSince({ root, before }),
				}),
				namesAdd: namesCase({ output: red.output, name: ADD.name }),
			}).toEqual({ ...REFUSED, namesAdd: false })
		})
	},
)
