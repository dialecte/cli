/**
 * The texts of a test file a red left open (design FRZ-1 D6): the block green, the gate, the commit hook and
 * `tdd status` print once per open file, the note on each row of it, and the gate's reason part.
 */

/** The block's first line: `{file}`, `{count}` (its refused rows, one per label). */
export const FILE_OPEN_HEADER =
	'open  {file}  red left it open: {count} refused row(s); no row of it counts until a red freezes it'

/** The block's first line when the file was edited since that red: `{file}`, `{count}`. */
export const FILE_OPEN_EDITED =
	'open  {file}  edited since the red that left it open: {count} refused row(s); no row of it counts until a red freezes it'

/** One refused row of the block: `{row}`, `{reason}` (the refusal's text), `{route}`. */
export const FILE_OPEN_ROW = '  refused  {row}  {reason}  route: {route}'

/** The interim route of a refused row, until RTE-1 owns the route: `{lot}`. */
export const FILE_OPEN_ROUTE =
	'its refusal above says why; settle it in a test-writer station (lot station {lot} start test-writer --step <n>: prove it red, or fix what the refusal names), then dialecte tdd red'

/** The block's last line. */
export const FILE_OPEN_THEN = '  then dialecte tdd red'

/** What a row's note says of its file: open at these bytes, or edited since the red that left it open. */
export const OPEN_NOTE_STATES = {
	open: 'its file is open',
	edited: 'its file is open and edited since the red that left it open',
} as const

/** The note of a row with no refusal of its own: `{state}`, `{count}`. */
export const OPEN_NOTE_OTHER =
	'{state}: red refused {count} row(s) of it, not this one; no row of it counts until a red freezes it'

/** The note of a row the red refused: `{state}`. */
export const OPEN_NOTE_SELF =
	'{state}: red refused this row; no row of it counts until a red freezes it'

/** The gate's reason part for the open files: `{count}`, `{files}`. */
export const FILE_OPEN_REASON = '{count} test file(s) open: {files}'

/**
 * The detail of the `refused` line of an orphaned red (a red-receipted case the green run gave no verdict) whose file a
 * red left open: `GREEN_BALANCE_DETAILS['file-open']`; the file's block names each refused row and its route.
 */
export const FILE_OPEN_ORPHANED =
	'its file is open: a red left refused rows in it; no row of it counts until a red freezes it (its open block names each refused row and its route)'
