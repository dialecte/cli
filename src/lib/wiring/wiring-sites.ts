/** The wiring sites table of a design text (WIR-1 D1): the pure parser and the faults of the table's form. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { PLAN_LINE_SEPARATOR } from '../store/brief.constants.ts'
import {
	WIRING_ABSOLUTE_PATH_PATTERN,
	WIRING_CELLS_BEFORE_NOTE,
	WIRING_COLUMNS,
	WIRING_DASH,
	WIRING_FILE_PATTERN,
	WIRING_FORMS,
	WIRING_HEADER,
	WIRING_HEADING,
	WIRING_NONE_REASONS,
	WIRING_NONE_SITE,
	WIRING_OLD_EXPORT_PATTERN,
	WIRING_OUT,
	WIRING_PARENT_SEGMENT,
	WIRING_SEPARATOR_PATTERN,
	WIRING_SITE_PATTERN,
	WIRING_STEP_BOUNDS,
	WIRING_STEP_PATTERN,
	WIRING_TEXTS,
} from './wiring.constants.ts'

import type {
	CellFault,
	RawCells,
	WiringBound,
	WiringColumn,
	WiringFault,
	WiringNoneReason,
	WiringRow,
	WiringSiteRow,
	WiringStepCell,
	WiringTable,
} from './wiring.types.ts'

/**
 * The table of a design text. A table with any fault holds no row: a malformed table binds nothing, so a later check
 * never reads a row of it.
 */
export function wiringTableOf(params: { text: string }): WiringTable {
	const lines = params.text.split(PLAN_LINE_SEPARATOR)
	const headings = lines.flatMap((line, index) => (line === WIRING_HEADING ? [index] : []))
	if (headings.length === 0)
		return { rows: [], faults: [faultOf({ template: WIRING_TEXTS.missingHeading, values: {} })] }
	const faults: WiringFault[] = headings
		.slice(1)
		.map((index) =>
			faultOf({ template: WIRING_TEXTS.secondHeading, values: { line: String(index + 1) } }),
		)
	const section = sectionOf({ lines, heading: headings[0] })
	faults.push(...section.faults)
	const rows = section.rows
	return faults.length === 0 ? { rows, faults: [] } : { rows: [], faults }
}

/** Whether the text holds the table's heading line. */
export function hasWiringHeading(params: { text: string }): boolean {
	return params.text.split(PLAN_LINE_SEPARATOR).includes(WIRING_HEADING)
}

/** A fault from a message template: the heading and the header are always at hand. */
function faultOf(params: { template: string; values: Record<string, string> }): WiringFault {
	return {
		detail: fillMessage({
			template: params.template,
			values: { heading: WIRING_HEADING, header: WIRING_HEADER, ...params.values },
		}),
	}
}

/** The header, the separator and the rows that follow the heading at `heading` (0-based). */
function sectionOf(params: { lines: string[]; heading: number }): {
	rows: WiringRow[]
	faults: WiringFault[]
} {
	const { lines, heading } = params
	let index = heading + 1
	while (index < lines.length && lines[index].trim() === '') index += 1
	if (index >= lines.length) {
		return {
			rows: [],
			faults: [faultOf({ template: WIRING_TEXTS.noHeader, values: { line: String(heading + 1) } })],
		}
	}
	if (!isHeader(lines[index])) {
		return {
			rows: [],
			faults: [faultOf({ template: WIRING_TEXTS.header, values: { line: String(index + 1) } })],
		}
	}
	index += 1
	if (index < lines.length && WIRING_SEPARATOR_PATTERN.test(lines[index].trim())) index += 1
	const rows: WiringRow[] = []
	const faults: WiringFault[] = []
	const firstLineOf = new Map<string, number>()
	for (; index < lines.length && lines[index].startsWith('|'); index += 1) {
		const row = rowOf({ text: lines[index], line: index + 1 })
		faults.push(...row.faults)
		if (row.row === undefined) continue
		if (row.row.kind === 'site' && row.row.step.target !== WIRING_OUT) {
			const key = `${row.cells.step}\u0000${row.row.site}`
			const first = firstLineOf.get(key)
			if (first !== undefined)
				faults.push(duplicateFault({ row: row.row, first, step: row.cells.step }))
			else firstLineOf.set(key, row.row.line)
		}
		rows.push(row.row)
	}
	return { rows, faults }
}

/** Whether `line` is the header: the six columns, in order. */
function isHeader(line: string): boolean {
	const cells = line
		.trim()
		.replace(/^\||\|$/g, '')
		.split('|')
		.map((cell) => cell.trim())
	return (
		cells.length === WIRING_COLUMNS.length &&
		cells.every((cell, position) => cell === WIRING_COLUMNS[position])
	)
}

/** The fault of a site written twice in one step: both plan lines. */
function duplicateFault(params: { row: WiringSiteRow; first: number; step: string }): WiringFault {
	return {
		detail: fillMessage({
			template: WIRING_TEXTS.duplicate,
			values: {
				first: String(params.first),
				line: String(params.row.line),
				site: params.row.site,
				step: params.step,
			},
		}),
	}
}

/** A row of the table: its cells read, or the faults of its form. */
function rowOf(params: { text: string; line: number }): {
	row: WiringRow | undefined
	cells: RawCells
	faults: WiringFault[]
} {
	const cells = cellsOf(params.text)
	const empty: RawCells = { site: '', file: '', step: '', bound: '', oldExport: '', note: '' }
	if (cells === undefined) {
		const detail = fillMessage({
			template: WIRING_TEXTS.shortRow,
			values: { line: String(params.line) },
		})
		return { row: undefined, cells: empty, faults: [{ detail }] }
	}
	const cellFaults = cells.site === WIRING_NONE_SITE ? noneFaultsOf(cells) : siteFaultsOf(cells)
	if (cellFaults.length > 0) {
		const faults = cellFaults.map(({ column, form }) => ({
			detail: fillMessage({
				template: WIRING_TEXTS.cell,
				values: { line: String(params.line), column, form },
			}),
		}))
		return { row: undefined, cells, faults }
	}
	return { row: validRowOf({ cells, line: params.line }), cells, faults: [] }
}

/** The six cells of a row line. A `|` splits only outside backticks and unescaped; the Note is the rest of the line. */
function cellsOf(text: string): RawCells | undefined {
	const line = text.trimEnd()
	const cuts: number[] = []
	let inSpan = false
	for (let index = 1; index < line.length && cuts.length < WIRING_CELLS_BEFORE_NOTE; index += 1) {
		const char = line[index]
		if (char === '\\' && line[index + 1] === '|') index += 1
		else if (char === '`') inSpan = !inSpan
		else if (char === '|' && !inSpan) cuts.push(index)
	}
	if (cuts.length < WIRING_CELLS_BEFORE_NOTE) return undefined
	function cell(position: number): string {
		return line.slice(position === 0 ? 1 : cuts[position - 1] + 1, cuts[position]).trim()
	}
	const note = line
		.slice(cuts[WIRING_CELLS_BEFORE_NOTE - 1] + 1)
		.trim()
		.replace(/(?<!\\)\|$/, '')
		.trim()
	return {
		site: cell(0),
		file: cell(1),
		step: cell(2),
		bound: cell(3),
		oldExport: cell(4),
		note,
	}
}

/** The first cell of a `none` row that is off its form (the other cells are all `-`), as one fault. */
function noneFaultsOf(cells: RawCells): CellFault[] {
	const checks: { column: WiringColumn; valid: boolean; form: string }[] = [
		{ column: 'File', valid: cells.file === WIRING_DASH, form: WIRING_FORMS.dash },
		{ column: 'Step', valid: cells.step === WIRING_DASH, form: WIRING_FORMS.dash },
		{ column: 'Bound', valid: cells.bound === WIRING_DASH, form: WIRING_FORMS.dash },
		{ column: 'Old export', valid: cells.oldExport === WIRING_DASH, form: WIRING_FORMS.dash },
		{
			column: 'Note',
			valid: WIRING_NONE_REASONS.includes(cells.note as WiringNoneReason),
			form: WIRING_FORMS.noneNote,
		},
	]
	const off = checks.find((check) => !check.valid)
	return off === undefined ? [] : [{ column: off.column, form: off.form }]
}

/** Every cell of a site row that is off its form; a cell that depends on an off cell is not judged twice. */
function siteFaultsOf(cells: RawCells): CellFault[] {
	const faults: CellFault[] = []
	if (!WIRING_SITE_PATTERN.test(cells.site))
		faults.push({ column: 'Site', form: WIRING_FORMS.site })
	if (!isRelativePathCell(cells.file)) faults.push({ column: 'File', form: WIRING_FORMS.file })
	const step = stepOf(cells.step)
	if (step === undefined) faults.push({ column: 'Step', form: WIRING_FORMS.step })
	const bound = boundOf({ cell: cells.bound, step })
	if (bound === undefined) faults.push({ column: 'Bound', form: WIRING_FORMS.bound })
	else if (!isOldExportOf({ cell: cells.oldExport, bound }))
		faults.push({ column: 'Old export', form: WIRING_FORMS.oldExport })
	if (step?.target === WIRING_OUT && cells.note === '')
		faults.push({ column: 'Note', form: WIRING_FORMS.note })
	return faults
}

/** Whether a File cell is one backticked repository path: relative, no `..` segment. */
function isRelativePathCell(cell: string): boolean {
	const path = WIRING_FILE_PATTERN.exec(cell)?.[1]
	return isRelativePath(path)
}

function isRelativePath(path: string | undefined): path is string {
	return (
		path !== undefined &&
		!WIRING_ABSOLUTE_PATH_PATTERN.test(path) &&
		!path.split(/[/\\]/).includes(WIRING_PARENT_SEGMENT)
	)
}

/** The step a Step cell names, undefined when the cell is off its form. */
function stepOf(cell: string): WiringStepCell | undefined {
	const match = WIRING_STEP_PATTERN.exec(cell)
	if (match === null) return undefined
	return {
		feature: match[1],
		target: match[2] === WIRING_OUT ? WIRING_OUT : Number(match[2]),
	}
}

/**
 * The bound of a Bound cell, undefined when it is off its form: `-` on an `out` step, `row` or `compile` on a number.
 * Without a readable step only the cell's own values are judged.
 */
function boundOf(params: {
	cell: string
	step: WiringStepCell | undefined
}): WiringBound | undefined {
	const { cell, step } = params
	const known = cell === WIRING_DASH || WIRING_STEP_BOUNDS.some((bound) => bound === cell)
	if (!known) return undefined
	if (step === undefined) return cell as WiringBound
	const dash = cell === WIRING_DASH
	return dash === (step.target === WIRING_OUT) ? (cell as WiringBound) : undefined
}

/** Whether an Old export cell fits its bound: `name` in `path` on `compile`, else `-`. */
function isOldExportOf(params: { cell: string; bound: WiringBound }): boolean {
	if (params.bound !== 'compile') return params.cell === WIRING_DASH
	const match = WIRING_OLD_EXPORT_PATTERN.exec(params.cell)
	return match !== null && isRelativePath(match[2])
}

/** The row of cells whose forms were all checked. */
function validRowOf(params: { cells: RawCells; line: number }): WiringRow {
	const { cells, line } = params
	if (cells.site === WIRING_NONE_SITE)
		return { kind: 'none', line, reason: cells.note as WiringNoneReason }
	const oldExport = WIRING_OLD_EXPORT_PATTERN.exec(cells.oldExport)
	return {
		kind: 'site',
		line,
		site: WIRING_SITE_PATTERN.exec(cells.site)![1],
		file: WIRING_FILE_PATTERN.exec(cells.file)![1],
		step: stepOf(cells.step)!,
		bound: cells.bound as WiringBound,
		oldExport: oldExport === null ? undefined : { name: oldExport[1], path: oldExport[2] },
		note: cells.note,
	}
}
