/**
 * `lot station start` after a gate ran the package's generators since the last station end: a file that holds what an
 * unbroken chain of those runs made of its content at that end is no change made outside a station, so the start is
 * written; any other change is still refused, naming the file.
 */
import {
	GENERATED_BLOCK_FILE,
	GENERATED_NEW_FILE,
	GENERATED_WHOLE_FILE,
	blockTextOf,
	wholeTextOf,
} from '../../test/gate-generator-lot.constants.ts'
import {
	createGeneratorLot,
	loseGeneratedTree,
	passingGate,
	runGeneratorByHand,
	setInputs,
} from '../../test/gate-generator-lot.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { eventsOf, station } from '../../test/lot-station-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { overwrite, recordTestWriterEnd, treeBookLines } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GeneratorLot } from '../../test/gate-generator-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	name: string
	/** What happens after the end of the test-writer station. */
	after: (lot: GeneratorLot) => Promise<void>
}

type Refused = Row & {
	/** The files the refusal names. */
	files: string[]
}

const START = ['start', 'test-reviewer', '--step', '1']

async function gateWrites(lot: GeneratorLot, value: string): Promise<void> {
	setInputs({ lot, inputs: { x: value } })
	await passingGate({ lot })
}

/** The file written back as the end tree holds it: `git show <tree>:<file>`, here the committed text. */
function undo(lot: GeneratorLot, file: string): void {
	overwrite({ lot, file, text: git({ root: lot.worktree, args: ['show', `HEAD:${file}`] }) })
}

const goOn: Row[] = [
	{
		name: 'one gate after the end rewrote src/x.ts → the start is written',
		after: (lot) => gateWrites(lot, 'two'),
	},
	{
		name: 'two gates in a row rewrote src/x.ts → the start is written',
		after: async (lot) => {
			await gateWrites(lot, 'two')
			await gateWrites(lot, 'three')
		},
	},
	{
		name: 'the gate generated src/new.ts for the first time → the start is written',
		after: async (lot) => {
			setInputs({ lot, inputs: { new: 'two' } })
			await passingGate({ lot })
		},
	},
	{
		name: 'the gate wrote src/x.ts, it was undone, the next gate wrote it again → the start is written',
		after: async (lot) => {
			await gateWrites(lot, 'two')
			undo(lot, GENERATED_WHOLE_FILE)
			await gateWrites(lot, 'three')
		},
	},
	{
		name: 'the hand part of src/block.ts was edited before a gate, undone, then the gate again → the start is written',
		after: async (lot) => {
			overwrite({
				lot,
				file: GENERATED_BLOCK_FILE,
				text: blockTextOf({ value: 'one', hand: 'export const hand = 2\n' }),
			})
			setInputs({ lot, inputs: { block: 'two' } })
			await passingGate({ lot })
			undo(lot, GENERATED_BLOCK_FILE)
			await passingGate({ lot })
		},
	},
	{
		name: 'gate --hook ran the generator and wrote src/x.ts → the start is written',
		after: async (lot) => {
			setInputs({ lot, inputs: { x: 'two' } })
			await runHookIn({ cwd: lot.worktree })
		},
	},
	{
		name: 'gate --full rewrote src/x.ts → the start is written',
		after: async (lot) => {
			setInputs({ lot, inputs: { x: 'two' } })
			await passingGate({ lot, argv: ['--full'] })
		},
	},
]

const refused: Refused[] = [
	{
		name: 'src/x.ts edited by hand after the gate wrote it → refused, production src/x.ts',
		after: async (lot) => {
			await gateWrites(lot, 'two')
			overwrite({ lot, file: GENERATED_WHOLE_FILE, text: wholeTextOf('by hand') })
		},
		files: [GENERATED_WHOLE_FILE],
	},
	{
		name: 'the hand part of src/block.ts edited before a gate that rewrote only its own block → refused, production src/block.ts',
		after: async (lot) => {
			overwrite({
				lot,
				file: GENERATED_BLOCK_FILE,
				text: blockTextOf({ value: 'one', hand: 'export const hand = 2\n' }),
			})
			setInputs({ lot, inputs: { block: 'two' } })
			await passingGate({ lot })
		},
		files: [GENERATED_BLOCK_FILE],
	},
	{
		name: 'src/block.ts edited by hand, then a gate that writes only src/x.ts → refused, production src/block.ts alone',
		after: async (lot) => {
			overwrite({
				lot,
				file: GENERATED_BLOCK_FILE,
				text: blockTextOf({ value: 'one', hand: 'export const hand = 2\n' }),
			})
			await gateWrites(lot, 'two')
		},
		files: [GENERATED_BLOCK_FILE],
	},
	{
		name: 'the generator run by hand, no gate → refused, production src/x.ts and src/new.ts',
		after: async (lot) => {
			setInputs({ lot, inputs: { x: 'two', new: 'two' } })
			runGeneratorByHand({ lot })
		},
		files: [GENERATED_NEW_FILE, GENERATED_WHOLE_FILE],
	},
	{
		name: 'the tree before the gate run is no longer held by git → refused, production src/x.ts',
		after: async (lot) => {
			await gateWrites(lot, 'two')
			loseGeneratedTree({ lot, side: 'before' })
		},
		files: [GENERATED_WHOLE_FILE],
	},
	{
		name: 'the tree after the gate run is no longer held by git → refused, production src/x.ts',
		after: async (lot) => {
			await gateWrites(lot, 'two')
			loseGeneratedTree({ lot, side: 'after' })
		},
		files: [GENERATED_WHOLE_FILE],
	},
]

/** The end of the test writer, then what the row does after it. */
async function givenAfterEnd(row: Row): Promise<GeneratorLot> {
	const lot = createGeneratorLot()
	recordTestWriterEnd({ lot })
	await row.after(lot)
	return lot
}

/** The stations of the starts the lot's events hold past the walk's records. */
function reviewStartsOf(lot: GeneratorLot): number {
	return eventsOf(lot).filter(
		(event) => event.kind === 'station.start' && event.station === 'test-reviewer',
	).length
}

describe(
	'lot station start: a file the gate’s own generator wrote',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(goOn)('$name', async (row) => {
			const lot = await givenAfterEnd(row)

			const answered = station(lot, START)

			expect({ exitCode: answered.exitCode, reviewStarts: reviewStartsOf(lot) }).toEqual({
				exitCode: 0,
				reviewStarts: 1,
			})
		})

		it.each(refused)('$name', async (row) => {
			const lot = await givenAfterEnd(row)

			const answered = station(lot, START)

			expect(answered).toEqual({
				exitCode: 2,
				output: treeBookLines({
					lot,
					station: 'test-reviewer',
					files: row.files.map((file) => ({ kind: 'production' as const, file })),
					writers: { production: ['implementer'] },
				}).join('\n'),
			})
		})
	},
)
