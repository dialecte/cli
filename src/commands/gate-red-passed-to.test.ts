/**
 * A red leaves the open set through a `moved` entry only when its own case, or the case it was moved to, was judged at
 * its current text: the runs of real lots, read by `tdd green`, `tdd status` and the gate's tdd step.
 */
import { basename } from 'node:path'

import { gateStepOf, refusedLinesOf, refusedOfCase } from '../../test/orphaned-reds-lot.ts'
import {
	A_FILE,
	ACCEPT_REASON,
	ADD_BUG,
	ADD_DONE,
	ADD_FILE,
	ADD_STUB,
	C_FILE,
	CHECK_FILE,
	CHECK_IMPORT,
	CHECK_STRONG,
	CHECK_WEAK,
	HELPED_CALL,
	MOVE_REASON,
	NEW_FILE,
	NOT_SUB_ASSERTION,
	OLD_FILE,
	OTHER_SUM_ASSERTION,
	REFUSED_CALL,
	SUB_ASSERTION,
	SUB_DONE,
	SUB_FILE,
	SUB_IMPORT,
	SUB_STUB,
	SUM_ASSERTION,
	TRUE_ASSERTION,
	ZERO_ASSERTION,
} from '../../test/red-passed-to-lot.constants.ts'
import {
	accept,
	leftChangeLinesOf,
	leftFileLinesOf,
	lotWith,
	move,
	remove,
	revise,
	tdd,
	testFileOf,
	write,
} from '../../test/red-passed-to-lot.ts'
import { retire, retireWordsOf } from '../../test/retire-lot.ts'
import { git } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RedPassedLot } from '../../test/red-passed-to-lot.types.ts'

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const TIMEOUT = { timeout: LOT_TDD_SCENARIO_TIMEOUT }
const A_LABEL = `${A_FILE}::A`
const C_LABEL = `${C_FILE}::C`
const RENAMED_LABEL = `${A_FILE}::two > A`

/** A test file whose cases call the helper of `test/check.ts`. */
function helpedFileOf(params: { cases: ReadonlyArray<readonly [string, string]> }): string {
	return testFileOf({ cases: params.cases, imports: [CHECK_IMPORT] })
}

/** A helped file holding A inside `describe`. */
function underDescribe(describeTitle: string): string {
	return testFileOf({
		imports: [CHECK_IMPORT],
		describe: describeTitle,
		cases: [['A', HELPED_CALL]],
	})
}

/** A lot where A was red then green, then its `describe` renamed with the helper weakened, the rename accepted. */
async function renamedAcceptedLot(): Promise<RedPassedLot> {
	const lot = await lotWith({ add: ADD_BUG, files: { [CHECK_FILE]: CHECK_STRONG } })
	write({ lot, files: { [A_FILE]: helpedFileOf({ cases: [['A', HELPED_CALL]] }) } })
	await tdd({ lot, words: ['red'] })
	write({
		lot,
		files: {
			[CHECK_FILE]: CHECK_WEAK,
			[A_FILE]: testFileOf({
				imports: [CHECK_IMPORT],
				describe: 'two',
				cases: [
					['A', HELPED_CALL],
					['O', OTHER_SUM_ASSERTION],
				],
			}),
		},
	})
	await tdd({ lot, words: ['red'] })
	await accept({ lot, testCase: RENAMED_LABEL, reason: ACCEPT_REASON })
	await tdd({ lot, words: ['red'] })
	await move({ lot, from: A_LABEL, to: RENAMED_LABEL })
	write({ lot, files: { [ADD_FILE]: ADD_DONE } })
	return lot
}

/** A lot where A, alone in its file, was red on the stub then green. */
async function provenLot(params: { cFile?: string } = {}): Promise<RedPassedLot> {
	const lot = await lotWith({ add: ADD_STUB })
	write({
		lot,
		files: {
			[A_FILE]: testFileOf({ cases: [['A', SUM_ASSERTION]] }),
			...(params.cFile !== undefined && { [C_FILE]: params.cFile }),
		},
	})
	await tdd({ lot, words: ['red'] })
	write({ lot, files: { [ADD_FILE]: ADD_DONE } })
	await tdd({ lot, words: ['green'] })
	return lot
}

/** A's file deleted, C written as `text`, the move A → C declared. */
async function mergeInto(params: { lot: RedPassedLot; text: string }): Promise<void> {
	const { lot, text } = params
	remove({ lot, file: A_FILE })
	write({ lot, files: { [C_FILE]: text } })
	await move({ lot, from: A_LABEL, to: C_LABEL })
}

/** `tdd red` then `tdd green`; the green's refused lines of A. */
async function owedAfterRuns(lot: RedPassedLot): Promise<string[]> {
	await tdd({ lot, words: ['red'] })
	const green = await tdd({ lot, words: ['green'] })
	return refusedOfCase({ output: green.output, label: A_LABEL })
}

/** `tdd green`'s exit and the refused lines of A. */
async function greenReadOf(lot: RedPassedLot) {
	const green = await tdd({ lot, words: ['green'] })
	return {
		exitCode: green.exitCode,
		owed: refusedOfCase({ output: green.output, label: A_LABEL }),
	}
}

/**
 * A base case A red in the lot (the base production is wrong) beside its sibling O, both moved to C's file with their
 * calls, the helper `helper`; `tdd red` and `tdd green` name the sibling only, the production then right.
 */
async function movedBaseRedLot(params: { helper: string }): Promise<RedPassedLot> {
	const lot = await lotWith({
		add: ADD_BUG,
		files: { [CHECK_FILE]: CHECK_STRONG, [A_FILE]: helpedFileOf({ cases: [['A', HELPED_CALL]] }) },
	})
	const both = helpedFileOf({
		cases: [
			['A', HELPED_CALL],
			['O', SUM_ASSERTION],
		],
	})
	write({ lot, files: { [A_FILE]: both } })
	await tdd({ lot, words: ['red'] })
	remove({ lot, file: A_FILE })
	write({ lot, files: { [CHECK_FILE]: params.helper, [C_FILE]: both } })
	await move({ lot, from: A_LABEL, to: `${C_FILE}::A` })
	await move({ lot, from: `${A_FILE}::O`, to: `${C_FILE}::O` })
	await tdd({ lot, words: ['red', `${C_FILE}::O`] })
	write({ lot, files: { [ADD_FILE]: ADD_DONE } })
	await tdd({ lot, words: ['green', `${C_FILE}::O`] })
	return lot
}

describe('tdd green over a moved target accepted with a weakened helper', TIMEOUT, () => {
	it('describe renamed, the rename accepted, then lot moved → A refused as gone from its file', async () => {
		const lot = await renamedAcceptedLot()

		const green = await tdd({ lot, words: ['green'] })

		expect(refusedOfCase({ output: green.output, label: A_LABEL })).toEqual(
			leftFileLinesOf(A_LABEL),
		)
	})

	it('A renamed twice under one call, the middle name never run, the last accepted → A refused', async () => {
		const lot = await lotWith({ add: ADD_BUG, files: { [CHECK_FILE]: CHECK_STRONG } })
		const first = `${A_FILE}::one > A`
		const middle = `${A_FILE}::two > A`
		const last = `${A_FILE}::three > A`
		write({ lot, files: { [A_FILE]: underDescribe('one') } })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [A_FILE]: underDescribe('two') } })
		await move({ lot, from: first, to: middle })
		// the sibling's own red freezes the helper
		const withSibling = testFileOf({
			imports: [CHECK_IMPORT],
			describe: 'three',
			cases: [
				['A', HELPED_CALL],
				['O', OTHER_SUM_ASSERTION],
			],
		})
		write({ lot, files: { [CHECK_FILE]: CHECK_WEAK, [A_FILE]: withSibling } })
		await tdd({ lot, words: ['red'] })
		await accept({ lot, testCase: last, reason: ACCEPT_REASON })
		await tdd({ lot, words: ['red'] })
		await move({ lot, from: middle, to: last })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })

		const green = await tdd({ lot, words: ['green'] })

		expect(refusedOfCase({ output: green.output, label: first })).toEqual(leftFileLinesOf(first))
	})

	it('A moved to another file under the same title, the move accepted → A refused', async () => {
		const lot = await lotWith({ add: ADD_BUG, files: { [CHECK_FILE]: CHECK_STRONG } })
		const only = helpedFileOf({ cases: [['A', HELPED_CALL]] })
		const target = `${C_FILE}::A`
		write({ lot, files: { [A_FILE]: only } })
		await tdd({ lot, words: ['red'] })
		remove({ lot, file: A_FILE })
		// the sibling's own red freezes the helper
		const withSibling = helpedFileOf({
			cases: [
				['A', HELPED_CALL],
				['O', OTHER_SUM_ASSERTION],
			],
		})
		write({ lot, files: { [CHECK_FILE]: CHECK_WEAK, [C_FILE]: withSibling } })
		await tdd({ lot, words: ['red'] })
		await accept({ lot, testCase: target, reason: ACCEPT_REASON })
		await tdd({ lot, words: ['red'] })
		await move({ lot, from: A_LABEL, to: target })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })

		const green = await tdd({ lot, words: ['green'] })

		expect(refusedOfCase({ output: green.output, label: A_LABEL })).toEqual(
			leftChangeLinesOf(A_LABEL),
		)
	})

	it('the renamed case accepted, then a person retires A → tdd green exits 0', async () => {
		const lot = await renamedAcceptedLot()
		await retire({
			cwd: lot.lot.start.repository,
			words: retireWordsOf({
				stranded: { lot: lot.lot, name: basename(lot.lot.lotFolder) },
				testCase: A_LABEL,
			}),
			now: lot.now(),
		})

		const green = await tdd({ lot, words: ['green'] })

		expect(green.exitCode).toBe(0)
	})
})

describe('tdd green over a red carried by tdd red', TIMEOUT, () => {
	it('A renamed, its red carried → exit 0, A not owed', async () => {
		const lot = await lotWith({ add: ADD_STUB })
		write({ lot, files: { [A_FILE]: testFileOf({ cases: [['A', SUM_ASSERTION]] }) } })
		await tdd({ lot, words: ['red'] })
		write({
			lot,
			files: { [A_FILE]: testFileOf({ describe: 'two', cases: [['A', SUM_ASSERTION]] }) },
		})
		await move({ lot, from: A_LABEL, to: RENAMED_LABEL })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })

		const read = await greenReadOf(lot)

		expect(read).toEqual({ exitCode: 0, owed: [] })
	})

	it('C carried and green, then edited under a revision → A not owed', async () => {
		const lot = await lotWith({ add: ADD_STUB })
		write({ lot, files: { [A_FILE]: testFileOf({ cases: [['A', SUM_ASSERTION]] }) } })
		await tdd({ lot, words: ['red'] })
		await mergeInto({ lot, text: testFileOf({ cases: [['C', SUM_ASSERTION]] }) })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })
		await tdd({ lot, words: ['green'] })
		write({
			lot,
			files: {
				[C_FILE]: testFileOf({ cases: [['C', `${SUM_ASSERTION}; ${ZERO_ASSERTION}`]] }),
			},
		})
		await revise({ lot, testCase: C_LABEL })
		await tdd({ lot, words: ['red'] })

		const read = await greenReadOf(lot)

		expect(read).toEqual({ exitCode: 0, owed: [] })
	})
})

describe('a revised moved target', TIMEOUT, () => {
	/** A base case C unchanged beside the lot's own red A. */
	async function baseTargetLot(): Promise<RedPassedLot> {
		const lot = await lotWith({
			add: ADD_STUB,
			files: { [C_FILE]: testFileOf({ cases: [['C', TRUE_ASSERTION]] }) },
		})
		write({
			lot,
			files: {
				[A_FILE]: testFileOf({ cases: [['A', SUM_ASSERTION]] }),
				[C_FILE]: testFileOf({
					cases: [
						['C', TRUE_ASSERTION],
						['O', OTHER_SUM_ASSERTION],
					],
				}),
			},
		})
		await tdd({ lot, words: ['red'] })
		return lot
	}

	/** C's call edited so that it asserts another thing that always holds. */
	const EDITED_C = testFileOf({
		cases: [
			['C', 'expect(1).toBe(1)'],
			['O', OTHER_SUM_ASSERTION],
		],
	})

	it('a base case unchanged, edited and revised with no red → tdd green owes A', async () => {
		const lot = await baseTargetLot()
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })
		await tdd({ lot, words: ['green'] })
		await mergeInto({ lot, text: EDITED_C })
		await revise({ lot, testCase: C_LABEL })
		await tdd({ lot, words: ['red'] })

		const green = await tdd({ lot, words: ['green'] })

		expect(refusedOfCase({ output: green.output, label: A_LABEL })).toEqual(
			leftChangeLinesOf(A_LABEL),
		)
	})

	it('C edited and declared revised with no receipt yet → tdd status owes no A', async () => {
		const lot = await baseTargetLot()
		await mergeInto({ lot, text: EDITED_C })
		await revise({ lot, testCase: C_LABEL })

		const status = await tdd({ lot, words: ['status'] })

		expect(refusedOfCase({ output: status.output, label: A_LABEL })).toEqual([])
	})
})

describe('a red case merged into a case proven on its own red', TIMEOUT, () => {
	const OWN_C = testFileOf({ cases: [['C', ZERO_ASSERTION]] })

	it('C revised to assert nothing → A owed', async () => {
		const lot = await provenLot({ cFile: OWN_C })
		await mergeInto({ lot, text: testFileOf({ cases: [['C', TRUE_ASSERTION]] }) })
		await revise({ lot, testCase: C_LABEL })

		const owed = await owedAfterRuns(lot)

		expect(owed).toEqual(leftChangeLinesOf(A_LABEL))
	})

	it('C keeping its text → exit 0, A not owed', async () => {
		const lot = await provenLot({ cFile: OWN_C })
		await mergeInto({ lot, text: OWN_C })
		await tdd({ lot, words: ['red'] })

		const read = await greenReadOf(lot)

		expect(read).toEqual({ exitCode: 0, owed: [] })
	})

	/** A proven, then C added and red in a whole `tdd red` that keeps A, C green alone. */
	async function laterRedLot(params: { aCases: ReadonlyArray<readonly [string, string]> }) {
		const lot = await lotWith({ add: ADD_STUB, files: { [SUB_FILE]: SUB_STUB } })
		write({ lot, files: { [A_FILE]: testFileOf({ cases: params.aCases }) } })
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [ADD_FILE]: ADD_DONE } })
		await tdd({ lot, words: ['green'] })
		write({
			lot,
			files: { [C_FILE]: testFileOf({ imports: [SUB_IMPORT], cases: [['C', SUB_ASSERTION]] }) },
		})
		await tdd({ lot, words: ['red'] })
		write({ lot, files: { [SUB_FILE]: SUB_DONE } })
		await tdd({ lot, words: ['green', C_FILE] })
		await mergeInto({
			lot,
			text: testFileOf({ imports: [SUB_IMPORT], cases: [['C', NOT_SUB_ASSERTION]] }),
		})
		await revise({ lot, testCase: C_LABEL })
		return lot
	}

	it('C added and red after A was proven, then revised to assert nothing → A owed', async () => {
		const lot = await laterRedLot({ aCases: [['A', SUM_ASSERTION]] })

		const owed = await owedAfterRuns(lot)

		expect(owed).toEqual(leftChangeLinesOf(A_LABEL))
	})

	it("an always-refused row keeping A's file out of the freeze, C then revised to assert nothing → A owed", async () => {
		const lot = await laterRedLot({
			aCases: [
				['A', SUM_ASSERTION],
				['R', REFUSED_CALL],
			],
		})

		const owed = await owedAfterRuns(lot)

		expect(owed).toEqual(leftChangeLinesOf(A_LABEL))
	})
})

describe('a file moved with its bytes', TIMEOUT, () => {
	/** A red in its own file, the base's old file moved with its bytes, `from` recorded as moved to `to`. */
	async function movedOntoLot(params: { title: string; from: string; to: string }) {
		const lot = await lotWith({
			add: ADD_STUB,
			files: { [OLD_FILE]: testFileOf({ cases: [[params.title, TRUE_ASSERTION]] }) },
		})
		write({ lot, files: { [A_FILE]: testFileOf({ cases: [['A', SUM_ASSERTION]] }) } })
		await tdd({ lot, words: ['red'] })
		remove({ lot, file: A_FILE })
		git({ root: lot.root, args: ['mv', OLD_FILE, NEW_FILE] })
		// a move onto a case is recorded only while the run lists its file: edited for the verb, then put back
		if (params.to.includes('::')) {
			write({
				lot,
				files: {
					[NEW_FILE]: testFileOf({ cases: [[params.title, TRUE_ASSERTION]] }) + '// edited\n',
				},
			})
		}
		await move({ lot, from: params.from, to: params.to })
		if (params.to.includes('::')) {
			write({ lot, files: { [NEW_FILE]: testFileOf({ cases: [[params.title, TRUE_ASSERTION]] }) } })
		}
		const green = await tdd({ lot, words: ['green'] })
		return refusedOfCase({ output: green.output, label: A_LABEL })
	}

	it('a file entry and a case entry onto unrelated cases of it → A owed in both', async () => {
		const byFile = await movedOntoLot({ title: 'A', from: A_FILE, to: NEW_FILE })
		const byCase = await movedOntoLot({ title: 'Z', from: A_LABEL, to: `${NEW_FILE}::Z` })

		expect({ byFile, byCase }).toEqual({
			byFile: leftChangeLinesOf(A_LABEL),
			byCase: leftChangeLinesOf(A_LABEL),
		})
	})
})

describe('a base case red in the lot, moved with its call', TIMEOUT, () => {
	const target = `${C_FILE}::A`

	it('helper weakened, only its sibling run → the gate fails on a missing receipt of the target', async () => {
		const lot = await movedBaseRedLot({ helper: CHECK_WEAK })

		const step = await gateStepOf({ root: lot.root })

		expect({
			status: step.status,
			missing: step.lines.some((line) => line.includes(target) && line.includes('missing receipt')),
		}).toEqual({ status: 'failed', missing: true })
	})

	it('helper kept, then a whole tdd red → the target red as moved, green and the gate pass', async () => {
		const lot = await movedBaseRedLot({ helper: CHECK_STRONG })

		const red = await tdd({ lot, words: ['red'] })
		const green = await tdd({ lot, words: ['green'] })
		const step = await gateStepOf({ root: lot.root })

		expect({
			carried: red.output.split('\n').filter((line) => line.startsWith(`red      ${target}  `)),
			green: green.exitCode,
			gate: step.status,
			refused: refusedLinesOf(step.lines),
		}).toEqual({
			carried: [`red      ${target}  moved from ${A_LABEL}  flags: moved`],
			green: 0,
			gate: 'passed',
			refused: [],
		})
	})

	it('a base case moved and never red → tdd status reads it unchanged', async () => {
		const only = testFileOf({ cases: [['A', SUM_ASSERTION]] })
		const lot = await lotWith({ add: ADD_DONE, files: { [A_FILE]: only } })
		remove({ lot, file: A_FILE })
		// other bytes: a file moved as it is reads `unchanged` before the move entry is read
		write({ lot, files: { [C_FILE]: `${only}// moved\n` } })
		// the verb names no case without a receipt once its file is gone: the entry is written in the lot file
		write({
			lot,
			files: {
				'.dialecte/lot.json': JSON.stringify({
					moved: [{ from: A_LABEL, to: target, reason: MOVE_REASON }],
				}),
			},
		})

		const status = await tdd({ lot, words: ['status'] })

		expect(status.output.split('\n').filter((line) => line.includes(target))).toEqual([
			`unchanged  ${target}`,
		])
	})
})
