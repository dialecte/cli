/**
 * The markdown tables of a lot's review records, read: cells, the findings table, any table by its first header
 * cell. Pure text in and out, so a read-only verb reads its records with no lock and no process.
 */

import {
	CELL_SEPARATOR_PATTERN,
	FINDING_ID_PATTERN,
	ROUND_PATTERN,
} from './review-rounds.constants.ts'

import type { LedgerTable, MarkdownTable } from './review-rounds.types.ts'

/** A value as a ledger cell writes it: `|` escaped. */
export function escapeCell(value: string): string {
	return value.replace(/\|/g, '\\|')
}

/** A ledger cell's value as written by `escapeCell`, read back: `\|` is `|`. */
export function unescapeCell(cell: string): string {
	return cell.replace(/\\\|/g, '|')
}

/**
 * The cells of a table line (`| a | b \| c |` → `a`, `b \| c`), trimmed; undefined when the line is no
 * table line. An escaped `\|` is no separator.
 */
export function tableCells(line: string): string[] | undefined {
	const trimmed = line.replace(/\r$/, '').trim()
	if (!trimmed.startsWith('|')) return undefined
	const cells = trimmed.split(CELL_SEPARATOR_PATTERN).slice(1)
	if (/(?<!\\)\|$/.test(trimmed)) cells.pop()
	return cells.map((cell) => cell.trim())
}

/** The findings table among the ledger's lines: a header whose first cell is `id`, its separator, its rows. */
export function findLedgerTable(lines: string[]): LedgerTable | undefined {
	const table = findTable({ lines, firstCell: 'id' })
	if (!table) return undefined
	return {
		lastLine: table.lastLine,
		rows: table.rowLines.map(function ledgerRow(line) {
			const cells = tableCells(lines[line]) ?? []
			return { line, id: cells[0], round: roundOfRow(cells) }
		}),
	}
}

/**
 * The first markdown table among the lines whose header's first cell is `firstCell`: a header, its
 * separator, the row lines up to the first line that is no table line.
 */
export function findTable(params: {
	lines: string[]
	firstCell: string
}): MarkdownTable | undefined {
	const { lines } = params
	for (let index = 0; index + 1 < lines.length; index++) {
		const header = tableCells(lines[index])
		const separator = tableCells(lines[index + 1])
		if (header?.[0] !== params.firstCell || !separator?.every((cell) => /^:?-+:?$/.test(cell)))
			continue
		const rowLines: number[] = []
		let line = index + 2
		for (; line < lines.length && tableCells(lines[line]); line++) rowLines.push(line)
		return { lastLine: line - 1, rowLines }
	}
	return undefined
}

/** A row's round: its round cell, else the round its id names. */
function roundOfRow(cells: string[]): number | undefined {
	if (ROUND_PATTERN.test(cells[1] ?? '')) return Number(cells[1])
	const id = FINDING_ID_PATTERN.exec(cells[0])
	return id ? Number(id[1]) : undefined
}
