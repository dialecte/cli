/**
 * A red of a case that moved is answered only by a red of its target that recorded exactly that red (`movedFrom`), or
 * by a red of the target still standing at its current text: the runs of real lots, read by `tdd green` and the gate.
 */
import { gateStepOf, refusedOfCase } from '../../test/orphaned-reds-lot.ts'
import {
	A_FILE,
	ADD_BUG,
	ADD_DONE,
	ADD_FILE,
	ADD_PRODUCT,
	ADD_STUB,
	C_FILE,
	CHECK_FILE,
	CHECK_IMPORT,
	CHECK_STRONG,
	CHECK_STRONGER,
	FOUR_SUM_ASSERTION,
	HELPED_CALL,
	MIDDLE_FILE,
	NOT_SUB_ASSERTION,
	OLD_FILE,
	OTHER_SUM_ASSERTION,
	REVISE_REASON,
	REWRITTEN_CALL,
	SECOND_FILE,
	SIBLING_PRELUDE,
	SIBLING_ROWS,
	SUB_ASSERTION,
	SUB_BUG,
	SUB_DONE,
	SUB_FILE,
	SUB_IMPORT,
	SUB_STUB,
	SUM_ASSERTION,
	TABLE_FILE,
	TRUE_ASSERTION,
	TWO_PROJECTS_CONFIG,
	X_FILE,
	ZERO_ASSERTION,
} from '../../test/red-passed-to-lot.constants.ts'
import {
	leftChangeLinesOf,
	leftFileLinesOf,
	lotWith,
	move,
	remove,
	revise,
	tdd,
	testFileOf,
	write,
	writeProduction,
} from '../../test/red-passed-to-lot.ts'
import { git } from '../../test/scratch-repository.ts'
import { reviseEntries } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RedPassedLot } from '../../test/red-passed-to-lot.types.ts'

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const TIMEOUT = { timeout: LOT_TDD_SCENARIO_TIMEOUT }
const A = `${A_FILE}::A`
const C = `${C_FILE}::C`
const X = `${X_FILE}::X`
const MOVED_A = `${C_FILE}::A`
const MIDDLE_A = `${MIDDLE_FILE}::A`
const OWED = { green: 1, owed: leftChangeLinesOf(A), gate: 'failed' }
const PASSES = { green: 0, owed: [], gate: 'passed' }

/** A test file of one case, which may assert `sub`. */
function fileOf(title: string, call: string): string {
	return testFileOf({ imports: [SUB_IMPORT], cases: [[title, call]] })
}

const HELPED_A = testFileOf({ imports: [CHECK_IMPORT], cases: [['A', HELPED_CALL]] })

/** `tdd green` and the gate: the green's exit, the refused lines of `label`, the gate's status. */
async function verdictOf(params: { lot: RedPassedLot; label?: string }) {
	const { lot, label = A } = params
	const green = await tdd({ lot, words: ['green'] })
	const gate = await gateStepOf({ root: lot.root })
	return {
		green: green.exitCode,
		owed: refusedOfCase({ output: green.output, label }),
		gate: gate.status,
	}
}

/** A whole `tdd red`, then the verdict of `label`. */
async function endOf(params: { lot: RedPassedLot; label?: string }) {
	await tdd({ lot: params.lot, words: ['red'] })
	return verdictOf(params)
}

/** `testCase` written as `text` in C's file and declared revised. */
async function reviseC(params: { lot: RedPassedLot; text: string; testCase?: string }) {
	const { lot, text, testCase = C } = params
	write({ lot, files: { [C_FILE]: text } })
	await revise({ lot, testCase })
}

/** Whether the output holds a line of `testCase` under `kind`. */
function hasLine(params: { output: unknown; kind: string; testCase: string }): boolean {
	const start = `${params.kind.padEnd(9)}${params.testCase}`
	return String(params.output)
		.split('\n')
		.some((line) => line.startsWith(start))
}

/** Each red receipt naming earlier cases, as `<case> [<project>] < <case> + <case>`. */
function namedRedsOf(params: { lot: RedPassedLot }): string[] {
	const ledger = readLedger(params.lot.root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries.flatMap((entry) =>
		entry.kind === 'red' && entry.movedFrom
			? [
					`${entry.file}::${entry.name} [${entry.project}] < ${entry.movedFrom.map((named) => named.case).join(' + ')}`,
				]
			: [],
	)
}

/** A lot where the cases of `files` were red on the stubs, then green. */
async function provenLot(params: {
	files: Record<string, string>
	committed?: Record<string, string>
}): Promise<RedPassedLot> {
	const lot = await lotWith({
		add: ADD_STUB,
		files: { [SUB_FILE]: SUB_STUB, ...params.committed },
	})
	write({ lot, files: params.files })
	await tdd({ lot, words: ['red'] })
	write({ lot, files: { [ADD_FILE]: ADD_DONE } })
	await tdd({ lot, words: ['green'] })
	return lot
}

/** A lot whose production is wrong, holding the helper, where A was red with `text`. */
async function redHelpedLot(params: { text: string }): Promise<RedPassedLot> {
	const lot = await lotWith({
		add: ADD_BUG,
		files: { [SUB_FILE]: SUB_BUG, [CHECK_FILE]: CHECK_STRONG },
	})
	write({ lot, files: { [A_FILE]: params.text } })
	await tdd({ lot, words: ['red'] })
	return lot
}

/** A red through the helper, its file deleted, C red on its own text, A → C and C revised declared before that red. */
async function answeredLot(): Promise<RedPassedLot> {
	const lot = await redHelpedLot({ text: HELPED_A })
	remove({ lot, file: A_FILE })
	write({ lot, files: { [C_FILE]: fileOf('C', SUM_ASSERTION) } })
	await move({ lot, from: A, to: C })
	await revise({ lot, testCase: C })
	await tdd({ lot, words: ['red'] })
	return lot
}

/** `lot`'s productions made right, then `tdd green`. */
async function fixAndGreen(params: { lot: RedPassedLot }): Promise<void> {
	const { lot } = params
	await writeProduction({ lot, files: { [ADD_FILE]: ADD_DONE, [SUB_FILE]: SUB_DONE } })
	await tdd({ lot, words: ['green'] })
}

/**
 * C rewritten to `call` and declared revised (`declared`: it already is), then the verdict of A, with whether the red
 * run took C as revised.
 */
async function revisedEnd(params: { lot: RedPassedLot; call: string; declared?: boolean }) {
	const { lot, call, declared } = params
	const text = fileOf('C', call)
	if (declared) write({ lot, files: { [C_FILE]: text } })
	else await reviseC({ lot, text })
	const red = await tdd({ lot, words: ['red'] })
	return {
		revised: hasLine({ output: red.output, kind: 'revised', testCase: C }),
		...(await verdictOf({ lot })),
	}
}

describe('an unrelated red of C, then C revised weak as the target of A', TIMEOUT, () => {
	/** C added and red while A is out of the run, C green, A's file gone, C emptied, then moved and revised. */
	async function unrelatedRedLot(params: {
		leave: 'skipped' | 'deleted' | 'kept'
	}): Promise<RedPassedLot> {
		const onlyA = testFileOf({ cases: [['A', SUM_ASSERTION]] })
		const lot = await provenLot({ files: { [A_FILE]: onlyA } })
		if (params.leave === 'skipped')
			write({ lot, files: { [A_FILE]: onlyA.replace("it('A'", "it.skip('A'") } })
		if (params.leave === 'deleted') remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('C', SUB_ASSERTION) } })
		const named = params.leave === 'kept' ? [C_FILE] : []
		await tdd({ lot, words: ['red', ...named] })
		write({ lot, files: { [SUB_FILE]: SUB_DONE } })
		await tdd({ lot, words: ['green', ...named] })
		if (params.leave !== 'deleted') remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('C', NOT_SUB_ASSERTION) } })
		await move({ lot, from: A, to: C })
		await revise({ lot, testCase: C })
		return lot
	}

	it.each([
		['A left skipped while C goes red', 'skipped' as const],
		['the file of A removed before C goes red', 'deleted' as const],
		['A still in place, C red and green in runs naming its file only', 'kept' as const],
	])('%s → green and the gate owe A', async (_name, leave) => {
		const lot = await unrelatedRedLot({ leave })

		const end = await endOf({ lot })

		expect(end).toEqual(OWED)
	})
})

describe('two cases merged into one', TIMEOUT, () => {
	const BOTH = {
		[A_FILE]: fileOf('A', SUM_ASSERTION),
		[X_FILE]: fileOf('X', OTHER_SUM_ASSERTION),
	}

	it('X declared moved after the red of C that carried A, C revised → X owed, A not', async () => {
		const lot = await provenLot({ files: BOTH })
		remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('A', SUM_ASSERTION) } })
		await move({ lot, from: A, to: MOVED_A })
		await tdd({ lot, words: ['red'] })
		await tdd({ lot, words: ['green'] })
		remove({ lot, file: X_FILE })
		write({ lot, files: { [C_FILE]: fileOf('A', REWRITTEN_CALL) } })
		await move({ lot, from: X, to: MOVED_A })
		await revise({ lot, testCase: MOVED_A })

		await tdd({ lot, words: ['red'] })
		const ofA = await verdictOf({ lot })
		const ofX = await verdictOf({ lot, label: X })

		expect({ a: ofA.owed, x: ofX, named: namedRedsOf({ lot }) }).toEqual({
			a: [],
			x: { green: 1, owed: leftChangeLinesOf(X), gate: 'failed' },
			named: [`${MOVED_A} [] < ${A}`],
		})
	})

	it('both moves declared before the carry of A, C revised → nothing owed at the carried text, X owed after', async () => {
		const lot = await provenLot({ files: BOTH })
		remove({ lot, file: A_FILE })
		remove({ lot, file: X_FILE })
		write({ lot, files: { [C_FILE]: fileOf('A', SUM_ASSERTION) } })
		await move({ lot, from: A, to: MOVED_A })
		await move({ lot, from: X, to: MOVED_A })
		const before = await endOf({ lot, label: X })
		await reviseC({ lot, text: fileOf('A', REWRITTEN_CALL), testCase: MOVED_A })

		const after = await endOf({ lot, label: X })

		expect({ before, after }).toEqual({
			before: PASSES,
			after: { green: 1, owed: leftChangeLinesOf(X), gate: 'failed' },
		})
	})

	it('A, X and C each red on its own text in one run, C emptied → A and X owed', async () => {
		const lot = await lotWith({ add: ADD_BUG, files: { [SUB_FILE]: SUB_BUG } })
		write({
			lot,
			files: {
				[A_FILE]: fileOf('A', SUM_ASSERTION),
				[X_FILE]: fileOf('X', SUB_ASSERTION),
				[C_FILE]: fileOf('C', FOUR_SUM_ASSERTION),
			},
		})
		await tdd({ lot, words: ['red'] })
		await move({ lot, from: A, to: C })
		await move({ lot, from: X, to: C })
		await tdd({ lot, words: ['red'] })
		await fixAndGreen({ lot })
		remove({ lot, file: A_FILE })
		remove({ lot, file: X_FILE })
		await reviseC({ lot, text: fileOf('C', TRUE_ASSERTION) })
		await tdd({ lot, words: ['red'] })

		const green = await tdd({ lot, words: ['green'] })

		expect([A, X].map((label) => refusedOfCase({ output: green.output, label }))).toEqual([
			leftChangeLinesOf(A),
			leftChangeLinesOf(X),
		])
	})
})

describe('the movedFrom of a red of C', TIMEOUT, () => {
	/** A proven, moved to the middle file, the middle moved on to C's file under `title` with `call`. */
	async function chainLot(params: { title: string; call: string; middleRun: boolean }) {
		const { title, call, middleRun } = params
		const lot = await provenLot({ files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
		const target = `${C_FILE}::${title}`
		remove({ lot, file: A_FILE })
		write({ lot, files: { [MIDDLE_FILE]: fileOf('A', SUM_ASSERTION) } })
		await move({ lot, from: A, to: MIDDLE_A })
		if (middleRun) await endOf({ lot })
		write({ lot, files: { [C_FILE]: fileOf(title, call) } })
		await expect(move({ lot, from: MIDDLE_A, to: target })).resolves.toBeUndefined()
		remove({ lot, file: MIDDLE_FILE })
		return { lot, target }
	}

	it('a chain with the middle case run → the middle case, then A', async () => {
		const { lot, target } = await chainLot({ title: 'A', call: SUM_ASSERTION, middleRun: true })
		await endOf({ lot })
		await reviseC({ lot, text: fileOf('A', REWRITTEN_CALL), testCase: target })

		const end = await endOf({ lot })

		expect({ end, named: namedRedsOf({ lot }) }).toEqual({
			end: PASSES,
			named: [`${MIDDLE_A} [] < ${A}`, `${target} [] < ${MIDDLE_A} + ${A}`],
		})
	})

	it.each([
		['carried', 'A', SUM_ASSERTION],
		['red on base', 'C', REWRITTEN_CALL],
	])('a chain with the middle case never run, C %s → A', async (kind, title, call) => {
		const { lot, target } = await chainLot({ title, call, middleRun: false })
		if (kind === 'red on base') await revise({ lot, testCase: target })
		await endOf({ lot })
		write({ lot, files: { [C_FILE]: fileOf(title, `${call}; ${OTHER_SUM_ASSERTION}`) } })
		if (kind === 'carried') await revise({ lot, testCase: target })

		const end = await endOf({ lot })

		expect({ end, named: namedRedsOf({ lot }) }).toEqual({
			end: PASSES,
			named: [`${target} [] < ${A}`],
		})
	})

	it('a merge of both texts declared revised, judged on the base → A and X', async () => {
		const lot = await provenLot({
			files: {
				[A_FILE]: fileOf('A', SUM_ASSERTION),
				[X_FILE]: fileOf('X', OTHER_SUM_ASSERTION),
			},
		})
		remove({ lot, file: A_FILE })
		remove({ lot, file: X_FILE })
		write({ lot, files: { [C_FILE]: fileOf('C', `${SUM_ASSERTION}; ${OTHER_SUM_ASSERTION}`) } })
		await move({ lot, from: A, to: C })
		await move({ lot, from: X, to: C })
		await revise({ lot, testCase: C })
		const first = await endOf({ lot })
		write({ lot, files: { [C_FILE]: fileOf('C', `${REWRITTEN_CALL}; ${OTHER_SUM_ASSERTION}`) } })

		const last = await endOf({ lot })

		expect({ first, last, named: namedRedsOf({ lot }) }).toEqual({
			first: PASSES,
			last: PASSES,
			named: [`${C} [] < ${A} + ${X}`],
		})
	})

	it('a file entry → the same name in the old file', async () => {
		const lot = await provenLot({ files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
		remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('A', SUM_ASSERTION) } })
		await move({ lot, from: A_FILE, to: C_FILE })
		await endOf({ lot })
		await reviseC({ lot, text: fileOf('A', REWRITTEN_CALL), testCase: MOVED_A })

		const end = await endOf({ lot })

		expect({ end, named: namedRedsOf({ lot }) }).toEqual({
			end: PASSES,
			named: [`${MOVED_A} [] < ${A}`],
		})
	})

	it('two projects under an entry without a suffix → each red its own project', async () => {
		const lot = await provenLot({
			files: { [A_FILE]: fileOf('A', SUM_ASSERTION) },
			committed: { 'vitest.config.ts': TWO_PROJECTS_CONFIG },
		})
		remove({ lot, file: A_FILE })
		write({
			lot,
			files: {
				[C_FILE]: fileOf('A', SUM_ASSERTION),
				'.dialecte/lot.json': JSON.stringify({
					moved: [{ from: A, to: MOVED_A, reason: REVISE_REASON }],
				}),
			},
		})
		const first = await endOf({ lot })
		await reviseC({ lot, text: fileOf('A', REWRITTEN_CALL), testCase: `${MOVED_A} [unit]` })
		await reviseEntries({
			root: lot.root,
			entries: [{ case: `${MOVED_A} [node]`, reason: REVISE_REASON }],
		})

		const last = await endOf({ lot })

		expect({ first: first.green, last, named: namedRedsOf({ lot }).sort() }).toEqual({
			first: 0,
			last: PASSES,
			named: [`${MOVED_A} [node] < ${A} [node]`, `${MOVED_A} [unit] < ${A} [unit]`],
		})
	})
})

describe('a red of C that answered for A, before C turned green on it', TIMEOUT, () => {
	/** A red, C red on its text as its move, C rewritten to assert `sub` before any green, then proven. */
	async function rewrittenBeforeGreenLot(): Promise<RedPassedLot> {
		const lot = await lotWith({ add: ADD_STUB, files: { [SUB_FILE]: SUB_STUB } })
		write({ lot, files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
		await tdd({ lot, words: ['red'] })
		remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('C', SUM_ASSERTION) } })
		await move({ lot, from: A, to: C })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [C_FILE]: fileOf('C', SUB_ASSERTION) } })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [SUB_FILE]: SUB_DONE } })
		await tdd({ lot, words: ['green'] })
		return lot
	}

	it('then emptied under a revision → green and the gate owe A', async () => {
		const lot = await rewrittenBeforeGreenLot()
		await reviseC({ lot, text: fileOf('C', NOT_SUB_ASSERTION) })

		const end = await endOf({ lot })

		expect(end).toEqual(OWED)
	})

	it('then edited, and the text of the first red of C put back → A owed until it is back', async () => {
		const lot = await rewrittenBeforeGreenLot()
		await reviseC({ lot, text: fileOf('C', NOT_SUB_ASSERTION) })
		const edited = await endOf({ lot })
		await writeProduction({ lot, files: { [ADD_FILE]: ADD_DONE } })
		write({ lot, files: { [C_FILE]: fileOf('C', SUM_ASSERTION) } })

		const back = await endOf({ lot })

		expect({ edited, back }).toEqual({ edited: OWED, back: PASSES })
	})

	it('green on it first, then rewritten under a revision → A not owed', async () => {
		const lot = await lotWith({ add: ADD_STUB, files: { [SUB_FILE]: SUB_STUB } })
		write({ lot, files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
		await tdd({ lot, words: ['red'] })
		remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('C', SUM_ASSERTION) } })
		await move({ lot, from: A, to: C })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })
		await tdd({ lot, words: ['green'] })
		await reviseC({ lot, text: fileOf('C', REWRITTEN_CALL) })

		const end = await endOf({ lot })

		expect(end).toEqual(PASSES)
	})
})

describe('the target rewritten as it moved', TIMEOUT, () => {
	it('revised, red on base, then edited again under the revision → green and the gate pass', async () => {
		const lot = await provenLot({ files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
		remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('C', REWRITTEN_CALL) } })
		await move({ lot, from: A, to: C })
		await revise({ lot, testCase: C })
		const firstRed = await tdd({ lot, words: ['red'] })
		const first = await verdictOf({ lot })
		write({ lot, files: { [C_FILE]: fileOf('C', `${REWRITTEN_CALL}; ${OTHER_SUM_ASSERTION}`) } })
		const lastRed = await tdd({ lot, words: ['red'] })

		const last = await verdictOf({ lot })

		expect({
			onBase: String(firstRed.output).includes('red on base'),
			revised: hasLine({ output: lastRed.output, kind: 'revised', testCase: C }),
			first,
			last,
			named: namedRedsOf({ lot }),
		}).toEqual({
			onBase: true,
			revised: true,
			first: PASSES,
			last: PASSES,
			named: [`${C} [] < ${A}`],
		})
	})

	/** A red in place, moved to C on another text, C revised before or after the red of both, A deleted. */
	async function inPlaceLot(params: { revisedBeforeRed: boolean; aAlone?: boolean }) {
		const lot = await redHelpedLot({ text: HELPED_A })
		write({ lot, files: { [C_FILE]: fileOf('C', SUM_ASSERTION) } })
		await move({ lot, from: A, to: C })
		if (params.revisedBeforeRed) await revise({ lot, testCase: C })
		await tdd({ lot, words: ['red'] })
		if (params.aAlone) await tdd({ lot, words: ['red', A_FILE] })
		remove({ lot, file: A_FILE })
		return lot
	}

	/** C edited once more after the green, red again, then the verdict. */
	async function editedEnd(params: { lot: RedPassedLot }) {
		const { lot } = params
		await fixAndGreen({ lot })
		write({ lot, files: { [C_FILE]: fileOf('C', REWRITTEN_CALL) } })
		const red = await tdd({ lot, words: ['red'] })
		return {
			revised: hasLine({ output: red.output, kind: 'revised', testCase: C }),
			...(await verdictOf({ lot })),
		}
	}

	it('declared revised before its red, A still there → A not owed', async () => {
		const lot = await inPlaceLot({ revisedBeforeRed: true })

		const end = await editedEnd({ lot })

		expect(end).toEqual({ revised: true, ...PASSES })
	})

	it('red with no revision yet → A owed', async () => {
		const lot = await inPlaceLot({ revisedBeforeRed: false })
		await fixAndGreen({ lot })

		const end = await revisedEnd({ lot, call: REWRITTEN_CALL })

		expect(end).toEqual({ revised: true, ...OWED })
	})

	it('A red again alone after the red of C → A owed', async () => {
		const lot = await inPlaceLot({ revisedBeforeRed: true, aAlone: true })

		const end = await editedEnd({ lot })

		expect(end).toEqual({ revised: true, ...OWED })
	})

	it('A red again alone, then a whole red with A deleted → A not owed', async () => {
		const lot = await inPlaceLot({ revisedBeforeRed: true, aAlone: true })
		await tdd({ lot, words: ['red'] })

		const end = await editedEnd({ lot })

		expect({ end, named: namedRedsOf({ lot }) }).toEqual({
			end: { revised: true, ...PASSES },
			named: [`${C} [] < ${A}`, `${C} [] < ${A}`],
		})
	})

	it('A owed, then the text of the own red of C put back → green and the gate pass', async () => {
		const lot = await inPlaceLot({ revisedBeforeRed: false })
		await fixAndGreen({ lot })
		const edited = await revisedEnd({ lot, call: ZERO_ASSERTION })
		write({ lot, files: { [C_FILE]: fileOf('C', SUM_ASSERTION) } })

		const putBack = await endOf({ lot })

		expect({ edited, putBack }).toEqual({ edited: { revised: true, ...OWED }, putBack: PASSES })
	})
})

describe('A restored after C answered for it, then deleted again', TIMEOUT, () => {
	/** A back in the change with `files`, red again, the productions made right, green, A's file deleted. */
	async function redAgain(params: {
		lot: RedPassedLot
		files: Record<string, string>
		alone?: boolean
	}): Promise<boolean> {
		const { lot, files, alone } = params
		const { [ADD_FILE]: add, ...testFiles } = files
		await writeProduction({ lot, files: add === undefined ? {} : { [ADD_FILE]: add } })
		write({ lot, files: testFiles })
		const red = await tdd({ lot, words: alone ? ['red', A_FILE] : ['red'] })
		await fixAndGreen({ lot })
		remove({ lot, file: A_FILE })
		return hasLine({ output: red.output, kind: 'red', testCase: A })
	}

	it('with another assertion, the red of C carried → A owed', async () => {
		const lot = await lotWith({ add: ADD_STUB, files: { [SUB_FILE]: SUB_STUB } })
		write({ lot, files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
		await tdd({ lot, words: ['red'] })
		remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('A', SUM_ASSERTION) } })
		await move({ lot, from: A, to: MOVED_A })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })
		await tdd({ lot, words: ['green'] })
		const again = await redAgain({ lot, files: { [A_FILE]: fileOf('A', SUB_ASSERTION) } })
		await reviseC({ lot, text: fileOf('A', TRUE_ASSERTION), testCase: MOVED_A })

		const end = await endOf({ lot })

		expect({ again, end }).toEqual({ again: true, end: OWED })
	})

	it.each([
		['with a helper made stronger, C already green', CHECK_STRONGER, {}, true],
		['with a stronger helper, before any green of C', CHECK_STRONGER, {}, false],
		['as it was, on another production state', CHECK_STRONG, { [ADD_FILE]: ADD_PRODUCT }, false],
	])('%s → A owed', async (_name, helper, production, greenFirst) => {
		const lot = await answeredLot()
		const named = namedRedsOf({ lot })
		if (greenFirst) {
			await writeProduction({ lot, files: { [ADD_FILE]: ADD_DONE } })
			await tdd({ lot, words: ['green'] })
		}
		const again = await redAgain({
			lot,
			files: { [A_FILE]: HELPED_A, [CHECK_FILE]: helper, ...production },
			alone: !greenFirst,
		})

		const end = await revisedEnd({ lot, call: TRUE_ASSERTION, declared: true })

		expect({ named, again, end }).toEqual({
			named: [`${C} [] < ${A}`],
			again: true,
			end: { revised: true, ...OWED },
		})
	})

	it('with a stronger helper, C keeping the text of its own red → A not owed', async () => {
		const lot = await answeredLot()
		await writeProduction({ lot, files: { [ADD_FILE]: ADD_DONE } })
		await tdd({ lot, words: ['green'] })
		const again = await redAgain({
			lot,
			files: { [A_FILE]: HELPED_A, [CHECK_FILE]: CHECK_STRONGER },
		})

		const end = await endOf({ lot })

		expect({ again, end }).toEqual({ again: true, end: PASSES })
	})

	it.each([
		[
			'with another assertion',
			fileOf('A', SUM_ASSERTION),
			fileOf('A', SUB_ASSERTION),
			CHECK_STRONG,
		],
		['with a stronger helper', HELPED_A, HELPED_A, CHECK_STRONGER],
	])(
		'%s, a whole red while C still fails, C emptied → A owed',
		async (_name, first, restored, helper) => {
			const lot = await redHelpedLot({ text: first })
			remove({ lot, file: A_FILE })
			write({ lot, files: { [C_FILE]: fileOf('C', SUM_ASSERTION) } })
			await move({ lot, from: A, to: C })
			await tdd({ lot, words: ['red'] })
			const again = await redAgain({
				lot,
				files: { [A_FILE]: restored, [CHECK_FILE]: helper },
			})

			const end = await revisedEnd({ lot, call: TRUE_ASSERTION })

			expect({ again, end }).toEqual({ again: true, end: { revised: true, ...OWED } })
		},
	)

	it('the move recorded before the red of an unrelated C, C emptied → A owed', async () => {
		const lot = await lotWith({ add: ADD_BUG, files: { [SUB_FILE]: SUB_BUG } })
		write({ lot, files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })
		await tdd({ lot, words: ['green'] })
		write({ lot, files: { [C_FILE]: fileOf('C', SUB_ASSERTION) } })
		await move({ lot, from: A, to: C })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [SUB_FILE]: SUB_DONE } })
		await tdd({ lot, words: ['green'] })
		remove({ lot, file: A_FILE })

		const end = await revisedEnd({ lot, call: TRUE_ASSERTION })

		expect(end).toEqual({ revised: true, ...OWED })
	})
})

describe('a file entry, then a case entry out of the new file', TIMEOUT, () => {
	/** A moved with its file to the second file and red there, then on to C; `direct` also declares A → C. */
	async function twoHopLot(params: { direct: boolean }): Promise<RedPassedLot> {
		const onlyA = testFileOf({ cases: [['A', SUM_ASSERTION]] })
		const lot = await lotWith({ add: ADD_BUG })
		write({ lot, files: { [A_FILE]: onlyA } })
		await tdd({ lot, words: ['red'] })
		remove({ lot, file: A_FILE })
		write({ lot, files: { [SECOND_FILE]: onlyA } })
		await move({ lot, from: A_FILE, to: SECOND_FILE })
		await tdd({ lot, words: ['red'] })
		remove({ lot, file: SECOND_FILE })
		write({ lot, files: { [C_FILE]: onlyA } })
		await move({ lot, from: `${SECOND_FILE}::A`, to: MOVED_A })
		if (params.direct) await move({ lot, from: A, to: MOVED_A })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })
		await tdd({ lot, words: ['green'] })
		const edited = testFileOf({ cases: [['A', REWRITTEN_CALL]] })
		await reviseC({ lot, text: edited, testCase: MOVED_A })
		return lot
	}

	it('the move from the first file declared before the red of C → A not owed', async () => {
		const lot = await twoHopLot({ direct: true })

		const end = await endOf({ lot })

		const answersA = namedRedsOf({ lot }).some(
			(line) => line.startsWith(`${MOVED_A} [] <`) && line.split(/ < | \+ /).includes(A),
		)
		expect({ end, answersA }).toEqual({ end: PASSES, answersA: true })
	})

	it('only the move from the second file declared → A owed', async () => {
		const lot = await twoHopLot({ direct: false })

		const end = await endOf({ lot })

		expect(end).toEqual(OWED)
	})
})

describe(
	'C another row of the call of A, the move declared before its red, then C emptied',
	TIMEOUT,
	() => {
		function rowsOf(rows: string[]): string {
			return rows.map((row) => `['${row}', ${SIBLING_ROWS[row]}] as const`).join(', ')
		}
		function loopOf(rows: string[]): string {
			return `${SIBLING_PRELUDE}for (const [name, prove] of [${rowsOf(rows)}]) it(name, () => prove())\n`
		}
		function tableOf(rows: string[]): string {
			return `${SIBLING_PRELUDE}it.each([${rowsOf(rows)}])('%s', (_name, prove) => prove())\n`
		}
		function blocksOf(rows: string[]): string {
			return `${SIBLING_PRELUDE}describe.each([${rowsOf(rows)}])('%s', (_name, prove) => { it('x', () => prove()) })\n`
		}
		const EMPTIED_CASE = `it('C', () => { ${TRUE_ASSERTION} })`
		const EMPTIED_BLOCK = `describe('C', () => { it('x', () => { ${TRUE_ASSERTION} }) })`

		it.each([
			['a loop, C added after the green of A', loopOf, '', EMPTIED_CASE, true],
			['a describe.each, C added after the green of A', blocksOf, ' > x', EMPTIED_BLOCK, true],
			['one it.each table, A and C red in one run', tableOf, '', EMPTIED_CASE, false],
		])('%s → A owed', async (_name, textOf, suffix, emptied, apart) => {
			const lot = await lotWith({ add: ADD_BUG, files: { [SUB_FILE]: SUB_BUG } })
			write({ lot, files: { [TABLE_FILE]: textOf(apart ? ['A'] : ['A', 'C']) } })
			await tdd({ lot, words: ['red'] })
			if (apart) {
				write({ lot, files: { [ADD_FILE]: ADD_DONE } })
				await tdd({ lot, words: ['green'] })
				write({ lot, files: { [TABLE_FILE]: textOf(['A', 'C']) } })
			}
			const from = `${TABLE_FILE}::A${suffix}`
			const to = `${TABLE_FILE}::C${suffix}`
			await move({ lot, from, to })
			await tdd({ lot, words: ['red'] })
			await fixAndGreen({ lot })
			write({ lot, files: { [TABLE_FILE]: `${SIBLING_PRELUDE}${emptied}\n` } })
			await revise({ lot, testCase: to })

			const end = await endOf({ lot, label: from })

			expect(end).toEqual({ green: 1, owed: leftFileLinesOf(from), gate: 'failed' })
		})
	},
)

/** A red on the stub, then moved to C with its call: the red of C names A and is not green yet. */
async function movedRedLot(): Promise<RedPassedLot> {
	const lot = await lotWith({ add: ADD_STUB, files: { [SUB_FILE]: SUB_STUB } })
	write({ lot, files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
	await tdd({ lot, words: ['red'] })
	remove({ lot, file: A_FILE })
	write({ lot, files: { [C_FILE]: fileOf('C', SUM_ASSERTION) } })
	await move({ lot, from: A, to: C })
	await tdd({ lot, words: ['red'] })
	return lot
}

/** `movedRedLot`, C rewritten to `call` before any green (`declared` revised first, or not) and red again. */
async function rewrittenLot(params: { call: string; declared?: boolean }): Promise<RedPassedLot> {
	const lot = await movedRedLot()
	const text = fileOf('C', params.call)
	if (params.declared) await reviseC({ lot, text })
	else write({ lot, files: { [C_FILE]: text } })
	await tdd({ lot, words: ['red'] })
	return lot
}

describe('C edited before or after the green of its red naming A', TIMEOUT, () => {
	it('the same rewrite declared revised before its red → A not owed', async () => {
		const lot = await rewrittenLot({ call: REWRITTEN_CALL, declared: true })
		await fixAndGreen({ lot })

		const end = await revisedEnd({
			lot,
			call: `${REWRITTEN_CALL}; ${OTHER_SUM_ASSERTION}`,
			declared: true,
		})

		expect(end).toEqual({ revised: true, ...PASSES })
	})

	it('emptied before any green → C itself refused', async () => {
		const lot = await movedRedLot()
		write({ lot, files: { [ADD_FILE]: ADD_DONE, [SUB_FILE]: SUB_DONE } })
		await reviseC({ lot, text: fileOf('C', NOT_SUB_ASSERTION) })

		const { green, owed, gate } = await endOf({ lot, label: C })

		expect({ green, refused: owed.length, gate }).toEqual({ green: 1, refused: 1, gate: 'failed' })
	})

	it('not green yet → C itself refused, A not owed', async () => {
		const lot = await movedRedLot()

		const ofA = await verdictOf({ lot })
		const ofC = await verdictOf({ lot, label: C })

		expect({ ofA, refusedC: ofC.owed.length }).toEqual({
			ofA: { green: 1, owed: [], gate: 'failed' },
			refusedC: 1,
		})
	})

	it('rewritten before any green, its first green at that text → A not owed', async () => {
		const lot = await rewrittenLot({ call: SUB_ASSERTION })
		write({ lot, files: { [ADD_FILE]: ADD_DONE, [SUB_FILE]: SUB_DONE } })

		const end = await verdictOf({ lot })

		expect(end).toEqual(PASSES)
	})
})

describe('A green in its old file, the file then moved', TIMEOUT, () => {
	it.each([
		['green again in the new file', true],
		['no green in the new file', false],
	])('its red carried, %s, then reworked → A not owed', async (_name, green) => {
		const lot = await provenLot({ files: { [A_FILE]: fileOf('A', SUM_ASSERTION) } })
		remove({ lot, file: A_FILE })
		write({ lot, files: { [C_FILE]: fileOf('A', SUM_ASSERTION) } })
		await move({ lot, from: A_FILE, to: C_FILE })
		await tdd({ lot, words: ['red'] })
		if (green) await tdd({ lot, words: ['green'] })
		await reviseC({ lot, text: fileOf('A', REWRITTEN_CALL), testCase: MOVED_A })

		const end = await endOf({ lot })

		expect(end).toEqual(PASSES)
	})

	it("a base file moved with the base's bytes, no red of the new file, then reworked → A owed", async () => {
		const base = fileOf('A', SUM_ASSERTION)
		const oldA = `${OLD_FILE}::A`
		const lot = await lotWith({ add: ADD_BUG, files: { [SUB_FILE]: SUB_BUG, [OLD_FILE]: base } })
		write({ lot, files: { [OLD_FILE]: `${base}// edited\n` } })
		await tdd({ lot, words: ['red'] })
		await fixAndGreen({ lot })
		write({ lot, files: { [OLD_FILE]: base } })
		git({ root: lot.root, args: ['mv', OLD_FILE, C_FILE] })
		await move({ lot, from: OLD_FILE, to: C_FILE })
		const moved = await verdictOf({ lot, label: oldA })
		await reviseC({ lot, text: fileOf('A', REWRITTEN_CALL), testCase: MOVED_A })

		const { green, owed, gate } = await endOf({ lot, label: oldA })

		expect({ moved, green, owed: owed.length, gate }).toEqual({
			moved: PASSES,
			green: 1,
			owed: 1,
			gate: 'failed',
		})
	})
})
