import type {
	ComposeRecordResult,
	FactoryRecord,
	KindRegistry,
	NewestKind,
	RecordChecks,
	RecordFault,
	Repositories,
	StoredRecord,
} from './records.types.ts'

/** The visibility of a record, which names the ref family it is kept on. */
export type RecordVisibility = FactoryRecord['visibility']

/** A new record, made on the records of the appended kind its stream holds now. */
export type ComposeOnStream = (stream: readonly FactoryRecord[]) => ComposeRecordResult

export type AppendRecordParams = {
	/** A folder of the repository that keeps the record. */
	root: string
	/** The stream of the record's subject, as `streamOf` names it: `lots/<lot>`, `runs/<month>`. */
	stream: string
	kind: string
	registry: KindRegistry
	/** The public-text checks of a shared record, the ones its composer is given. */
	checks: RecordChecks
	repositories: Repositories
	compose: ComposeOnStream
	/** How many times the record is composed while the stream keeps moving; 30 by default. */
	tries?: number
}

export type AppendRecordResult =
	| { ok: true; record: FactoryRecord; ref: string }
	| { ok: false; faults: readonly RecordFault[] }

export type ReadStreamParams = { root: string; stream: string; visibility: RecordVisibility }

export type ReadStreamResult =
	| { ok: true; records: readonly StoredRecord[] }
	| { ok: false; faults: readonly RecordFault[] }

export type GitRunParams = {
	root: string
	/** The git command first. */
	args: readonly string[]
	input?: string
	/** Set over the store's environment. */
	variables?: Readonly<Record<string, string>>
	/** `name=value` settings of this command alone. */
	settings?: readonly string[]
	/** The configured hooks, by name, that must not run. */
	disabledHooks?: readonly string[]
}

/** `why` starts with `git <command>: `; after it, what git wrote to stderr. */
export type GitRun =
	| { ok: true; stdout: Buffer; stderr: string; why: string }
	| { ok: false; status: number | null; why: string }

export type StreamRefParams = { root: string; ref: string }

/** The commit a ref names; none for an absent ref. */
export type RefHeadResult =
	| { ok: true; head: string | undefined }
	| { ok: false; faults: readonly RecordFault[] }

export type ReadRefParams = StreamRefParams & { visibility: RecordVisibility }

/** A stream as its ref holds it: the head read, the count of commits and each record by commit index. */
export type StreamReading =
	| { ok: true; head: string | undefined; commits: number; records: readonly StoredRecord[] }
	| { ok: false; faults: readonly RecordFault[] }

/** A file a commit adds, by the commit's index. */
export type AddedFile = { position: number; commit: string; path: string }

export type AppendRefusal = Extract<AppendRecordResult, { ok: false }>

/** What holds over every try: the ref, the visibility of the kind and the id of the first composing. */
export type AppendAttempt = AppendRecordParams & {
	newest: NewestKind
	ref: string
	visibility: RecordVisibility
	firstId: string | undefined
}

/** What one try ends with; `movedAfter` is the id composed before another writer moved the ref. */
export type AppendTurn = AppendRecordResult | { movedAfter: string }

/** A record ready to write: its bytes and the path they take. */
export type PreparedRecord = { ok: true; record: FactoryRecord; path: string; bytes: string }
