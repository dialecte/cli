/** The six columns of the wiring sites table, as the header writes them. */
export type WiringColumn = 'Site' | 'File' | 'Step' | 'Bound' | 'Old export' | 'Note'

/** A step cell: the brief's 1-based step number, or `out`; `feature` when the cell names the brief that reads it. */
export type WiringStepCell = { feature: string | undefined; target: number | 'out' }

/** How a site is bound: `row` by a behaviour, `compile` by the type check; `-` on an `out` row. */
export type WiringBound = 'row' | 'compile' | '-'

/** The reason a `none` row gives. */
export type WiringNoneReason = 'no production path' | 'new files only'

/** One valid row of a site: the plan line it is written on, its cells read. */
export type WiringSiteRow = {
	kind: 'site'
	line: number
	site: string
	file: string
	step: WiringStepCell
	bound: WiringBound
	oldExport: { name: string; path: string } | undefined
	note: string
}

/** One valid `none` row: the design touches no production site. */
export type WiringNoneRow = { kind: 'none'; line: number; reason: WiringNoneReason }

export type WiringRow = WiringSiteRow | WiringNoneRow

/** A site row on a numbered step. */
export type WiringStepRow = WiringSiteRow & { step: { target: number } }

/** A fault of the table: what is wrong, naming the plan line (and column) when there is one. */
export type WiringFault = { detail: string }

/** The table read from a design text. A table with any fault holds no row: nothing is bound by a malformed table. */
export type WiringTable = { rows: WiringRow[]; faults: WiringFault[] }

/** A cell off its form: the column and what the cell must be. */
export type CellFault = { column: WiringColumn; form: string }

/** The six cells of a row, as written (trimmed). */
export type RawCells = Record<'site' | 'file' | 'step' | 'bound' | 'oldExport' | 'note', string>

/** What a check of the table asks of the repository, answered by the caller: files are paths relative to its root. */
export type WiringPaths = {
	/** Whether the base commit holds the file. */
	existsAtBase: (file: string) => boolean
	/** Whether the base commit holds the path as a folder (a tree). */
	isFolderAtBase: (path: string) => boolean
	/** The text of the file at the base commit; undefined when the base holds none. */
	textAtBase: (file: string) => string | undefined
	/** Whether the file is production code of the package. */
	isProduction: (file: string) => boolean
	/** The text of the file at the landed head; undefined when the head holds none. Absent: the head is not read. */
	textAtHead?: (file: string) => string | undefined
}

/** The faults a verb words by its own route. */
export type WiringFaultKind =
	| 'unbound'
	| 'shared-behaviour'
	| 'old-still-exported'
	| 'outside-scope'

/**
 * A fault of the brief's rows: its detail, and the 0-based step it concerns (a site fault) or none (the plan's). A
 * fault a verb words by its own route also holds its kind and the values its templates fill.
 */
export type WiringBriefFault = {
	detail: string
	step?: number
	kind?: WiringFaultKind
	values?: Record<string, string>
	/** A site fault of a step already holding the most behaviours: its route replaces a behaviour, never adds one. */
	full?: boolean
}

/** The design text the wiring checks read, and what the lot's plan copy holds. */
export type WiringSource = {
	/** The last recorded design's copy, else the plan copy; undefined when the lot folder holds none. */
	text: string | undefined
	/** Whether `text` is a recorded design's. */
	recorded: boolean
	/** The plan copy (the start's source). */
	planText: string | undefined
	/** Whether the plan copy or any recorded design's copy held the `## Wiring sites` heading. */
	earlierTable: boolean
}

/** Which verb prints the lines. */
export type WiringVerb = 'brief' | 'approve'

/** The brief fields the wiring checks read. */
export type WiringBrief = { feature: string; steps: { behaviours: string[] }[] }

/** What a lot's wiring faults are judged from, read once: the table's own faults, or its rows with the scope and the repository answers. */
export type WiringLotReads =
	| { faults: WiringBriefFault[] }
	| { rows: WiringRow[]; scope: string[]; paths: WiringPaths }
