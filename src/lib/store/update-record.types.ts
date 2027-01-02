import type { TemporaryFileSeam } from './store.types.ts'

/** What an update answers: the whole new text of the record, the line of its refusal, or `keep` (nothing is written either way). */
export type RecordUpdateResult = { text: string } | { refuse: string } | { keep: true }

/** The synchronous update of a record: the text read (undefined when the file is absent) in, the answer out. */
export type RecordUpdate = (text: string | undefined) => RecordUpdateResult

/** What `updateRecord` answers: the text written, or the refusal line, and who refused: the update, or the lock wait. */
export type UpdateRecordOutcome =
	| { written: string }
	| { kept: true }
	| { refused: string; by: 'update' | 'lock' }

export type UpdateRecordParams = {
	/** The record file. */
	path: string
	/** The folder that holds the record lock (`lockFolderOf`). */
	lockFolder: string
	update: RecordUpdate
	/** Called once the temporary file is written and before it replaces the record. */
	afterTemporaryWritten?: TemporaryFileSeam
}

export type WithRecordLockParams<Result> = {
	/** The record the refusal names. */
	path: string
	/** The folder that holds the record lock (`lockFolderOf`). */
	lockFolder: string
	/** The synchronous work of the hold. */
	run: () => Result
}

/** What `withRecordLock` answers: what the work answered, or the line of a lock not taken within the wait. */
export type WithRecordLockOutcome<Result> = { ran: Result } | { refused: string }
