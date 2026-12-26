import type { RecordEnvelope } from '../json-schema/generated/record-envelope.schema.generated.ts'
import type { JsonSchema, JsonSchemas, SchemaFault } from '../json-schema/json-schema.types.ts'
import type { MARKED_DEFS } from './records.constants.ts'

export type RecordSubject = RecordEnvelope['subject']

export type RecordAuthor = RecordEnvelope['author']

/** The id and time of a record, made once by its writer. */
export type RecordStamp = { id: string; writtenAt: string }

/** What a writer gives; the kind gives the version and the visibility. */
export type RecordDraft = {
	stamp: RecordStamp
	kind: string
	subject: RecordSubject
	author: RecordAuthor
	parents: readonly string[]
	supersedes: readonly string[]
	body: Readonly<Record<string, unknown>>
}

/** A record whole, as the envelope schema describes it. */
export type FactoryRecord = RecordEnvelope

/** `kind → version → schema`, the schema of the whole record. */
export type KindRegistry = Readonly<Record<string, Readonly<Record<number, JsonSchema>>>>

/** The public-text checks of a shared record: a label refuses the value, nothing lets it pass. */
export type RecordChecks = {
	text: (value: string) => string | undefined
	path: (value: string) => string | undefined
}

/** What the repositories declare: `undefined` is undeclared (the own one) or not known (a target). */
export type Repositories = {
	own: 'public' | 'private' | undefined
	visibilityOf: (identity: string) => 'public' | 'private' | undefined
}

/** One refused field, by its dotted path (`body.items[1].text`), and why; never the value. */
export type RecordFault = { field: string; why: string }

export type ComposeRecordParams = {
	draft: RecordDraft
	registry: KindRegistry
	checks: RecordChecks
	repositories: Repositories
}

export type ComposeRecordResult =
	| { ok: true; record: FactoryRecord }
	| { ok: false; faults: readonly RecordFault[] }

/** A def of the envelope file a kind may refer to. */
export type MarkedDef = (typeof MARKED_DEFS)[number]

export type MarkedValue = { path: readonly (string | number)[]; value: unknown }

export type MarkedValuesParams = { record: unknown; schema: JsonSchema; def: MarkedDef }

/** One step of the walk that collects marked values: a value, its schema node and the file that holds it. */
export type MarkWalk = {
	value: unknown
	node: unknown
	label: string
	schemas: JsonSchemas
	def: MarkedDef
	path: MarkedValue['path']
}

export type ReferenceFaultsParams = {
	record: unknown
	schema: JsonSchema
	repositories: Repositories
}

/** A value of a record that names another repository, with the word stored beside it. */
export type CrossingReference = {
	field: string
	repository: string
	word: unknown
}

export type NewestKind = { version: number; schema: JsonSchema; label: string }

export type SchemaFaultsOfRecordParams = { record: unknown; newest: NewestKind | undefined }

export type ContentFaultsParams = {
	record: { visibility?: unknown }
	schema: JsonSchema
	checks: RecordChecks
	repositories: Repositories
}

export type MarkedChecksParams = {
	record: { visibility?: unknown }
	schema: JsonSchema
	checks: RecordChecks
}

export type RecordStampParams = { at: Date; random: Uint8Array }

export type UlidParams = { time: number; random: Uint8Array }

export type KindRegistryFaultsParams = { registry: KindRegistry }

export type StringFaultsParams = { label: string; schema: JsonSchema }

/** One node of a kind schema under the form walk. */
export type FormWalk = {
	label: string
	pointer: string
	node: unknown
	root: JsonSchema
	/** True in the body and the defs, where every object is closed. */
	closed: boolean
}

export type KindSchemaFaults = readonly SchemaFault[]

/** A record as a store holds it: the commit's index, the file's path and what the file holds. */
export type StoredRecord = { position: number; path: string; value: unknown }

/** What orders records: never their time. */
export type Orderable = { position: number; id: string; parents: readonly string[] }

export type RecordOrderParams<Item extends Orderable> = { records: readonly Item[] }

/** What a card tells of a record the reader can read the envelope of. */
export type CardHead = {
	subject: RecordSubject
	author: RecordAuthor
	writtenAt: string
}

/** A record, or a card in its place: of a newer cli, of an unknown kind, or damaged. */
export type DisplayEntry =
	| { type: 'record'; record: FactoryRecord; superseded: boolean }
	| {
			type: 'card'
			card: 'newer' | 'unknown-kind' | 'damaged'
			kind: string
			id: string
			head: CardHead | null
			faults: readonly RecordFault[]
			superseded: boolean
	  }

export type DisplayReadParams = {
	records: readonly StoredRecord[]
	registry: KindRegistry
}

export type JudgeReadParams = DisplayReadParams & {
	/** The kinds the judge decides on. */
	reads: readonly string[]
	repositories: Repositories
}

/** A fault of one stored record, by its id. */
export type JudgeFault = RecordFault & { id: string }

export type JudgeReadResult =
	| { ok: true; records: readonly { record: FactoryRecord; superseded: boolean }[] }
	| { ok: false; faults: readonly JudgeFault[] }

/** What a reader makes of one stored record, before any judging. */
export type Reading = Orderable & {
	kind: string
	/** The ids it supersedes; none when its envelope cannot be read. */
	supersedes: readonly string[]
} & (
		| { state: 'record'; record: FactoryRecord; schema: JsonSchema }
		| { state: 'newer'; field: 'envelope' | 'kindVersion'; head: CardHead | null }
		| { state: 'unknown-kind'; head: CardHead }
		| { state: 'damaged'; faults: readonly RecordFault[] }
	)

export type ReadingParams = { stored: StoredRecord; registry: KindRegistry }

export type StandingFaultsParams = {
	record: FactoryRecord
	stream: readonly FactoryRecord[]
}
