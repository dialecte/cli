/**
 * `lot station start implementer-strong` is checked as an implementer's (G1-TE step 1): production files changed after
 * the last station end refuse it with the lines of ST-1 naming `implementer-strong`.
 */
import { recordWalkUpTo, eventsOf, station } from '../../test/lot-station-workspace.ts'
import { STATION_TREE_ANCHOR_STATION } from '../../test/station-tree-lot.constants.ts'
import {
	createStationTreeLot,
	overwrite,
	recordAnchorEnd,
	refusalLines,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { ListedFile } from '../../test/station-tree-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = {
	name: string
	/** Changes made after the anchor end. */
	after: (lot: StationLot) => void
	station: string
	refused: ListedFile[]
}

const rows: Row[] = [
	{
		name: 'G1: src/a.ts modified after the end, implementer-strong start → refused, production src/a.ts',
		after: (lot) => overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' }),
		station: 'implementer-strong',
		refused: [{ kind: 'production', file: 'src/a.ts' }],
	},
]

describe(
	'lot station start implementer-strong: production files changed after the last end',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(rows)('$name', (row) => {
			const lot = createStationTreeLot()
			recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
			recordAnchorEnd({ lot })
			row.after(lot)
			const before = eventsOf(lot).length

			const answered = station(lot, ['start', row.station, '--step', '1'])

			expect({
				exitCode: answered.exitCode,
				output: answered.output,
				written: eventsOf(lot).length - before,
			}).toEqual({
				exitCode: 2,
				output: refusalLines({ lot, station: row.station, files: row.refused }).join('\n'),
				written: 0,
			})
		})
	},
)
