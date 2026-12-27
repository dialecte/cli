/**
 * The print table's rows held to the command map without running anything: a new command or verb with no row, a row
 * naming nothing, and a `--json` usage line its row does not account for. `command-print-table` runs the rows.
 *
 * @guard
 */
import { PRINT_ROWS } from '../../../test/print-table.constants.ts'
import { printTableGapsOf, rowKeysOf } from '../../../test/print-table.ts'

import { describe, expect, it } from 'vitest'

import type { PrintRow, PrintTableGaps, RowKey } from '../../../test/print-table.types.ts'

const ROW: PrintRow = { argv: [], quotes: true }
const NO_GAP: PrintTableGaps = { missingRows: [], staleRows: [], jsonUnaccounted: [] }

/** The key of a command with no verb. */
function keyOf(params: { name: string; hasJson: boolean }): RowKey {
	const { name, hasJson } = params
	return { key: name, name, verb: undefined, hasJson }
}

describe('the print table rows', () => {
	it.each<{
		label: string
		keys: RowKey[]
		rows: Record<string, PrintRow>
		gaps: Partial<PrintTableGaps>
	}>([
		{
			label: 'a key of the map with no row → listed missing',
			keys: [keyOf({ name: 'held', hasJson: false }), keyOf({ name: 'added', hasJson: false })],
			rows: { held: ROW },
			gaps: { missingRows: ['added'] },
		},
		{
			label: 'a row naming no key of the map → listed stale',
			keys: [keyOf({ name: 'held', hasJson: false })],
			rows: { held: ROW, gone: ROW },
			gaps: { staleRows: ['gone'] },
		},
		{
			label:
				'a --json usage whose row has neither a JSON form nor a reason for none → listed unaccounted',
			keys: ['bare', 'formed', 'reasoned'].map((name) => keyOf({ name, hasJson: true })),
			rows: {
				bare: ROW,
				formed: { ...ROW, json: ['--json'] },
				reasoned: { ...ROW, noJson: 'it answers no JSON' },
			},
			gaps: { jsonUnaccounted: ['bare'] },
		},
	])('$label', ({ keys, rows, gaps }) => {
		expect(printTableGapsOf({ keys, rows })).toEqual({ ...NO_GAP, ...gaps })
	})

	it('the real print table → no gap, with no cli spawned', () => {
		expect(printTableGapsOf({ keys: rowKeysOf(), rows: PRINT_ROWS })).toEqual(NO_GAP)
	})
})
