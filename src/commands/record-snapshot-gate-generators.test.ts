/**
 * `lot snapshot` after a gate ran the package's generators since the last station end: a file the gate wrote is taken
 * with the round, a hand edit of it is still refused.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { GENERATED_WHOLE_FILE, wholeTextOf } from '../../test/gate-generator-lot.constants.ts'
import {
	createGeneratorLot,
	passingGate,
	runGeneratorByHand,
	setInputs,
} from '../../test/gate-generator-lot.ts'
import {
	overwrite,
	recordTestWriterEnd,
	snapshotLot,
	treeBookLines,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GeneratorLot } from '../../test/gate-generator-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	name: string
	after: (lot: GeneratorLot) => Promise<void>
}

async function gateWrites(lot: GeneratorLot, value: string): Promise<void> {
	setInputs({ lot, inputs: { x: value } })
	await passingGate({ lot })
}

const taken: Row[] = [
	{
		name: 'one gate after the end rewrote src/x.ts → the snapshot is taken',
		after: (lot) => gateWrites(lot, 'two'),
	},
	{
		name: 'two gates in a row rewrote src/x.ts → the snapshot is taken',
		after: async (lot) => {
			await gateWrites(lot, 'two')
			await gateWrites(lot, 'three')
		},
	},
]

const refused: Row[] = [
	{
		name: 'src/x.ts edited by hand after the gate wrote it → refused, no snapshot',
		after: async (lot) => {
			await gateWrites(lot, 'two')
			overwrite({ lot, file: GENERATED_WHOLE_FILE, text: wholeTextOf('by hand') })
		},
	},
	{
		name: 'src/x.ts written by the generator run by hand → refused, no snapshot',
		after: async (lot) => {
			setInputs({ lot, inputs: { x: 'two' } })
			runGeneratorByHand({ lot })
		},
	},
]

async function givenAfterEnd(row: Row): Promise<GeneratorLot> {
	const lot = createGeneratorLot({ brief: true })
	recordTestWriterEnd({ lot })
	await row.after(lot)
	return lot
}

function roundTaken(lot: GeneratorLot): boolean {
	return existsSync(join(lot.lotFolder, 'round-1'))
}

describe(
	'lot snapshot: a file the gate’s own generator wrote',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(taken)('$name', async (row) => {
			const lot = await givenAfterEnd(row)

			const answered = snapshotLot({ lot, round: 1 })

			expect({ exitCode: answered.exitCode, taken: roundTaken(lot) }).toEqual({
				exitCode: 0,
				taken: true,
			})
		})

		it.each(refused)('$name', async (row) => {
			const lot = await givenAfterEnd(row)

			const answered = snapshotLot({ lot, round: 1 })

			expect({ answered, taken: roundTaken(lot) }).toEqual({
				answered: {
					exitCode: 2,
					output: treeBookLines({
						lot,
						snapshotRound: 1,
						files: [{ kind: 'production', file: GENERATED_WHOLE_FILE }],
						writers: { production: ['implementer'] },
					}).join('\n'),
				},
				taken: false,
			})
		})
	},
)
