/** The envelope file's name, as a kind's `$ref` names it. */
export const ENVELOPE_LABEL = 'record-envelope.schema.json'

/** The name a kind schema goes by while its `$ref`s are followed. */
export const KIND_LABEL = 'kind.schema.json'

/** The defs of the envelope a kind refers to; a `$ref` to one is the mark of the value. */
export const MARKED_DEFS = ['text', 'path', 'id', 'reference'] as const

/** The marked def that is free text: the one string def with no constraint of its own. */
export const TEXT_DEF = 'text'

/** The keys a draft holds; the others of a record are the composer's to set. */
export const DRAFT_KEYS: readonly string[] = [
	'stamp',
	'kind',
	'subject',
	'author',
	'parents',
	'supersedes',
	'body',
]

/** Why a record is refused, beside the words of the schema faults; never the value. */
export const REFUSAL_WHYS = {
	unknownKind: 'unknown kind',
	unknownKey: 'unknown key',
	visibilityInDraft: 'set by the kind, not by a draft',
	onBehalfOfMissing: 'missing, required when via is not null',
	publicText: 'public text: {label}',
	notChecked: 'not checked: the check failed',
	reference: 'a repository not known public cannot be referred to from one not declared private',
	declaredWord: 'not what the target repository declares (private when not known)',
	newer: 'newer than this cli reads: upgrade the cli',
	noSchema: 'no registered schema for this version',
	notRecordPath: 'not the path of a record',
	alreadyInStream: 'already in the stream',
	notInStream: 'no record of the stream',
	otherKind: 'a record of another kind',
	otherSubject: 'a record of another subject',
} as const

/** The visibilities a kind may take. */
export const VISIBILITIES: readonly unknown[] = ['local', 'shared']

/** Where a kind schema describes its body. */
export const BODY_POINTER = '/properties/body'

/** A record's path, `records/<kind>/<first 4 of id>/<id>.json`: its kind and its id. */
export const RECORD_PATH_PATTERN =
	/^records\/([a-z][a-z0-9-]*)\/([0-9A-Z]{4})\/(\2[0-9A-Z]{22})\.json$/

/** Why a kind schema is outside the forms. */
export const KIND_FORM_CAUSES = {
	root: 'the root is closed: a kind schema is open at its root',
	kind: 'kind is not the const of the registered kind',
	kindVersion: 'kindVersion is not the const of the registered version',
	visibility: 'visibility is not one const: local or shared',
	subject: 'subject.kind names no value',
	body: 'body is not a closed object',
	open: 'an object in the body is not closed',
	string: 'a string with no enum, const or pattern, and no marked def',
	list: 'a list with no items takes any string',
	oneOf: 'oneOf over objects hides an unknown field',
	ref: '$ref names neither a local def nor a marked def of the envelope',
} as const

/** The digits of a ULID, in value order (Crockford base 32). */
export const ULID_DIGITS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** The digits a ULID spends on its time, then on its random bytes. */
export const ULID_TIME_DIGITS = 10
export const ULID_RANDOM_DIGITS = 16
