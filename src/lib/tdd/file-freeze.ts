/**
 * The one reader of a test file's freeze state: frozen at its hash, left open by a red (a refused row and no red
 * row), edited since either, or never recorded; the record a red writes of a file it leaves open; and the texts every
 * reader prints of an open file: the note on each row, the block naming each refused row with its route.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { caseLabel } from './case-id.ts'
import {
	FILE_OPEN_EDITED,
	FILE_OPEN_HEADER,
	FILE_OPEN_ROUTE,
	FILE_OPEN_ROW,
	FILE_OPEN_THEN,
	OPEN_NOTE_OTHER,
	OPEN_NOTE_SELF,
	OPEN_NOTE_STATES,
} from './file-freeze.constants.ts'
import { UNNAMED_LOT } from './tdd.constants.ts'

import type {
	FileFreeze,
	FileFreezeParams,
	FreezeReaderParams,
	OpenFile,
	OpenFileLinesParams,
	OpenFileRead,
	OpenNoteParams,
	OpenRecordParams,
	OpenRefusal,
	OpenRouteParams,
} from './tdd.types.ts'

/**
 * The freeze state of `file` at `hash`, from one backward scan: a freeze at the hash wins whatever an open record
 * says (fail-closed), else the last entry naming the file in `files` or `open` decides.
 */
export function fileFreezeOf(params: FileFreezeParams): FileFreeze {
	const { ledger, file, hash } = params
	// the newest open record seen so far, scanning from the newest entry
	let open: OpenFile | undefined
	for (let index = ledger.entries.length - 1; index >= 0; index--) {
		const entry = ledger.entries[index]
		if (entry.kind !== 'freeze') continue
		if (file in entry.files) {
			// the newest freeze naming the file: at these bytes it is frozen, whatever a later open record says
			if (entry.files[file] === hash) return { kind: 'frozen' }
			return open === undefined ? { kind: 'edited', was: 'frozen' } : openFreezeOf({ open, hash })
		}
		open ??= entry.open?.[file]
	}
	return open === undefined ? { kind: 'never' } : openFreezeOf({ open, hash })
}

/**
 * The reader of each test file's freeze for one run: a single scan of the ledger per file of the run, however many
 * rows the file holds. A file the run holds no hash for is read at no bytes, as every reader treats it.
 */
export function freezeReaderOf(params: FreezeReaderParams): (file: string) => FileFreeze {
	const { ledger, testCode } = params
	const freezes = new Map(
		[...testCode].map(([file, hash]) => [file, fileFreezeOf({ ledger, file, hash })] as const),
	)
	return function freezeOf(file) {
		return freezes.get(file) ?? fileFreezeOf({ ledger, file, hash: '' })
	}
}

/** An open record read against the file's hash now: open at these bytes, or edited since. */
function openFreezeOf(params: { open: OpenFile; hash: string }): FileFreeze {
	const { open, hash } = params
	return open.hash === hash
		? { kind: 'open', refused: open.refused }
		: { kind: 'editedOpen', refused: open.refused }
}

/** The file as `TddState.openFiles` carries it when its state is open (edited since or not); undefined otherwise. */
export function openFileReadOf(params: {
	file: string
	freeze: FileFreeze
}): OpenFileRead | undefined {
	const { file, freeze } = params
	if (freeze.kind === 'open') return { file, refused: freeze.refused }
	if (freeze.kind === 'editedOpen') return { file, refused: freeze.refused, editedSince: true }
	return undefined
}

/**
 * What a red records of a file it leaves open at `hash`: its refused rows, plus, when the file was already open at
 * these bytes, the recorded rows this run did not judge again (a targeted re-red drops no refused row).
 */
export function openRecordOf(params: OpenRecordParams): OpenFile {
	const { ledger, file, hash, refused, rejudged } = params
	const prior = fileFreezeOf({ ledger, file, hash })
	const kept =
		prior.kind === 'open' ? prior.refused.filter((refusal) => !rejudged.includes(refusal.row)) : []
	return { hash, refused: [...refused, ...kept] }
}

/** The note of a row whose file is open (edited since or not): undefined when the file is not open. */
export function openNoteOf(params: OpenNoteParams): string | undefined {
	const { freeze, testCase } = params
	const open = openFileReadOf({ file: testCase.file, freeze })
	if (open === undefined) return undefined
	const state = open.editedSince ? OPEN_NOTE_STATES.edited : OPEN_NOTE_STATES.open
	const rows = refusedRowsOf(open.refused)
	return rows.some((refusal) => refusal.row === caseLabel(testCase))
		? fillMessage({ template: OPEN_NOTE_SELF, values: { state } })
		: fillMessage({ template: OPEN_NOTE_OTHER, values: { state, count: String(rows.length) } })
}

/**
 * The block every reader prints once per open file: its header (edited since or not), each refused row with its
 * reason and route, then the way out. Rows sharing one label print once.
 */
export function openFileLinesOf(params: OpenFileLinesParams): string[] {
	const { open, lot } = params
	const rows = refusedRowsOf(open.refused)
	return [
		fillMessage({
			template: open.editedSince ? FILE_OPEN_EDITED : FILE_OPEN_HEADER,
			values: { file: open.file, count: String(rows.length) },
		}),
		...rows.map((refusal) =>
			fillMessage({
				template: FILE_OPEN_ROW,
				values: {
					row: refusal.row,
					reason: refusal.reason,
					route: routeOf({ lot }),
				},
			}),
		),
		FILE_OPEN_THEN,
	]
}

/**
 * The route of a refused row of an open file (interim, until the route of a case state is one function): one text
 * whatever the refusal, settled in a test-writer station.
 */
export function routeOf(params: OpenRouteParams): string {
	return fillMessage({ template: FILE_OPEN_ROUTE, values: { lot: params.lot ?? UNNAMED_LOT } })
}

/** The refused rows, one per label, the first recorded kept. */
function refusedRowsOf(refused: readonly OpenRefusal[]): OpenRefusal[] {
	return refused.filter(
		(refusal, index) => refused.findIndex((other) => other.row === refusal.row) === index,
	)
}
