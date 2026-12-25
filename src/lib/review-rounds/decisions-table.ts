/**
 * `decisions.md` in a lot's hand-over folder, read: its rows `| decision | by | when |`, and the day a row names.
 * Pure reads, so a read-only verb reads the decisions with no lock and no process.
 */

import { existsSync, readFileSync } from 'node:fs'

import { findTable, tableCells, unescapeCell } from './ledger-table.ts'
import { DECISIONS_FIRST_CELL } from './review-rounds.constants.ts'

import type { DecisionRow } from './review-rounds.types.ts'

/** The rows of the decisions file at `path`, their pipes unescaped; none when the file is absent. */
export function readDecisions(path: string): DecisionRow[] {
	if (!existsSync(path)) return []
	const lines = readFileSync(path, 'utf8').split('\n')
	const table = findTable({ lines, firstCell: DECISIONS_FIRST_CELL })
	return (table?.rowLines ?? []).map(function decisionOf(line) {
		const [decision = '', by = '', when = ''] = (tableCells(lines[line]) ?? []).map(unescapeCell)
		return { decision, by, when }
	})
}

/** The local calendar day of `date`: `yyyy-mm-dd`. */
export function dayOf(date: Date): string {
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${date.getFullYear()}-${month}-${day}`
}
