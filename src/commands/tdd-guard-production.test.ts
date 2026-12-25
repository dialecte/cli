/**
 * `tdd red` refuses a red on a green case only at another production (design TDO-1 D1): data outside a case's call
 * grown at the production of its green is a red of the run (flagged `red after green`, unflagged under a case-form
 * `lot revised`), never a rollback refusal; production moved by an unrelated file keeps the refusal; a guard failing
 * once and passing alone still goes on with the `(flaky?)` line. Each case runs real vitest runs on its own scratch
 * package.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	TDO_ADD_IMPLEMENTED,
	TDO_ADD_STUB,
	TDO_ADD_TEST_GROWN,
	TDO_CASE,
	TDO_EXTRA_PRODUCTION,
	TDO_FLAG_RED_AFTER_GREEN,
	TDO_GUARD_LOT_SCENARIO_TIMEOUT,
	TDO_GUARD_SCENARIO_TIMEOUT,
	TDO_MORE_CASE,
	TDO_MORE_TEST,
	TDO_NOW,
} from '../../test/tdo-guard-production.constants.ts'
import {
	declareTdoRevised,
	lotVitestPackage,
	proveTdo,
	readLedger,
	receiptsAfter,
	receiptsSince,
	recordedSince,
	tdd,
} from '../../test/tdo-guard-production.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import {
	GUARD_FLAKY_LINE,
	ROLLBACK_REFUSAL_PREFIX,
	ROLLBACK_REFUSALS,
} from '../lib/tdd/tdd.constants.ts'

import { describe, expect, it } from 'vitest'

/** The label of a case as the refusal and flaky lines name it. */
function labelOf(testCase: { file: string; name: string }): string {
	return `${testCase.file}::${testCase.name}`
}

/** The guard refusal line of the TDO case, its green dated as the receipts of these rows are. */
const TDO_GUARD_LINE = fillMessage({
	template: ROLLBACK_REFUSALS.guard,
	values: { case: labelOf(TDO_CASE), at: TDO_NOW.toISOString() },
})

/** The line of the TDO case failing in the run and passing alone. */
const TDO_FLAKY_LINE = fillMessage({
	template: GUARD_FLAKY_LINE,
	values: { case: labelOf(TDO_CASE) },
})

function linesOf(output: string): string[] {
	return output.split('\n')
}

/** Whether a line of the run is a rollback refusal. */
function hasRefusalLine(output: string): boolean {
	return linesOf(output).some((line) => line.startsWith(ROLLBACK_REFUSAL_PREFIX))
}

/** The TDO case's test file, its case failing once (while the marker file exists, which it removes) then passing. */
function failOnceTestOf(marker: string): string {
	return [
		"import { add } from './add.ts'",
		"import { existsSync, unlinkSync } from 'node:fs'",
		"import { describe, expect, it } from 'vitest'",
		`const MARKER = ${JSON.stringify(marker)}`,
		"describe('add', () => {",
		"\tit('sums each row', () => { const once = existsSync(MARKER); if (once) unlinkSync(MARKER); expect(once ? 0 : add(1, 2)).toBe(3) })",
		'})',
		'',
	].join('\n')
}

describe(
	'tdd red: a green case refuses a red only at another production',
	{ timeout: TDO_GUARD_SCENARIO_TIMEOUT },
	() => {
		it('the TDO fixture (its table grown, production untouched) -> the case recorded red flagged red after green, exit 0, no refusal line', async () => {
			const root = createVitestPackage({})
			await proveTdo(root)
			writeFileSync(join(root, TDO_CASE.file), TDO_ADD_TEST_GROWN)
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				refusalLine: hasRefusalLine(red.output),
				receipts: receiptsAfter({ root, before }).map((receipt) => ({
					kind: receipt.kind,
					name: receipt.name,
					flags: receipt.flags,
				})),
			}).toEqual({
				exitCode: 0,
				refusalLine: false,
				receipts: [{ kind: 'red', name: TDO_CASE.name, flags: [TDO_FLAG_RED_AFTER_GREEN] }],
			})
		})

		it('the TDO fixture and an unrelated production file written -> refused naming the case, nothing recorded but the refusal', async () => {
			const root = createVitestPackage({})
			await proveTdo(root)
			writeFiles({
				root,
				files: { [TDO_CASE.file]: TDO_ADD_TEST_GROWN, 'src/extra.ts': TDO_EXTRA_PRODUCTION },
			})
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				refusalLine: linesOf(red.output).includes(TDO_GUARD_LINE),
				recorded: recordedSince({ root, before }),
			}).toEqual({ exitCode: 1, refusalLine: true, recorded: ['refused'] })
		})

		it('a green case failing once then passing alone at its own production, a new failing test file and no new production file -> the (flaky?) line, exit 0, no receipt for the case', async () => {
			const root = createVitestPackage({})
			const marker = join(temporaryFolder('dialecte-tdo-flaky-'), 'fail-once')
			const flakyTest = [
				"import { add } from './add.ts'",
				"import { existsSync, unlinkSync } from 'node:fs'",
				"import { describe, expect, it } from 'vitest'",
				`const MARKER = ${JSON.stringify(marker)}`,
				"describe('add', () => {",
				"\tit('sums each row', () => { const once = existsSync(MARKER); if (once) unlinkSync(MARKER); expect(once ? 0 : add(1, 2)).toBe(3) })",
				'})',
				'',
			].join('\n')
			writeFiles({ root, files: { 'src/add.ts': TDO_ADD_STUB, [TDO_CASE.file]: flakyTest } })
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), TDO_ADD_IMPLEMENTED)
			await tdd({ cwd: root, argv: ['green'] })
			writeFileSync(marker, '')
			writeFiles({ root, files: { [TDO_MORE_CASE.file]: TDO_MORE_TEST } })
			const before = readLedger(root).entries.length
			const greenProduction = receiptsAfter({ root, before: 0 }).find(
				(receipt) => receipt.kind === 'green',
			)?.productionHash

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				flaky: linesOf(red.output).includes(TDO_FLAKY_LINE),
				receipts: receiptsSince({ root, before }),
				sameProduction: receiptsAfter({ root, before }).map(
					(receipt) => receipt.productionHash === greenProduction,
				),
			}).toEqual({
				exitCode: 0,
				flaky: true,
				receipts: [`red ${TDO_MORE_CASE.name}`],
				sameProduction: [true],
			})
		})

		it("an own-production guard the run does not hold is not run: a targeted red of a new failing test file -> the new case recorded red, no (flaky?) line, the case's fail-once marker not consumed, no receipt for the case", async () => {
			const root = createVitestPackage({})
			const marker = join(temporaryFolder('dialecte-tdo-not-run-'), 'fail-once')
			writeFiles({
				root,
				files: { 'src/add.ts': TDO_ADD_STUB, [TDO_CASE.file]: failOnceTestOf(marker) },
			})
			await tdd({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), TDO_ADD_IMPLEMENTED)
			await tdd({ cwd: root, argv: ['green'] })
			writeFileSync(marker, '')
			writeFiles({ root, files: { [TDO_MORE_CASE.file]: TDO_MORE_TEST } })
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red', TDO_MORE_CASE.file] })

			expect({
				exitCode: red.exitCode,
				flaky: linesOf(red.output).includes(TDO_FLAKY_LINE),
				markerKept: existsSync(marker),
				receipts: receiptsSince({ root, before }),
			}).toEqual({
				exitCode: 0,
				flaky: false,
				markerKept: true,
				receipts: [`red ${TDO_MORE_CASE.name}`],
			})
		})
	},
)

describe(
	'tdd red under a case-form lot revised: the case is red, no flag',
	{ timeout: TDO_GUARD_LOT_SCENARIO_TIMEOUT },
	() => {
		it('the TDO fixture with a case-form lot revised of the case (its store line, its test-writer run) -> the case recorded red, no flag, exit 0', async () => {
			const { root, lot } = lotVitestPackage()
			await proveTdo(root)
			declareTdoRevised({ root, lot })
			writeFileSync(join(root, TDO_CASE.file), TDO_ADD_TEST_GROWN)
			const before = readLedger(root).entries.length

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({
				exitCode: red.exitCode,
				refusalLine: hasRefusalLine(red.output),
				receipts: receiptsAfter({ root, before }).map((receipt) => ({
					kind: receipt.kind,
					name: receipt.name,
					flags: receipt.flags ?? [],
				})),
			}).toEqual({
				exitCode: 0,
				refusalLine: false,
				receipts: [{ kind: 'red', name: TDO_CASE.name, flags: [] }],
			})
		})
	},
)
