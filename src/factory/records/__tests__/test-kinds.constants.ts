/** The kinds, drafts and doubles of the record tests: constants, so that no test kind ships as a schema file. */
import type { JsonSchema } from '../../json-schema/json-schema.types.ts'
import type {
	KindRegistry,
	RecordChecks,
	RecordDraft,
	RecordStamp,
	Repositories,
} from '../records.types.ts'

const ENVELOPE_DEFS = 'record-envelope.schema.json#/$defs'

export const TEXT_REF: JsonSchema = { $ref: `${ENVELOPE_DEFS}/text` }
export const PATH_REF: JsonSchema = { $ref: `${ENVELOPE_DEFS}/path` }
export const REFERENCE_REF: JsonSchema = { $ref: `${ENVELOPE_DEFS}/reference` }

const NOTE_BODY: JsonSchema = {
	type: 'object',
	required: ['title'],
	additionalProperties: false,
	properties: {
		title: TEXT_REF,
		items: {
			type: 'array',
			items: {
				type: 'object',
				required: ['text'],
				additionalProperties: false,
				properties: { text: TEXT_REF, at: PATH_REF },
			},
		},
	},
}

/** A kind schema of the test forms: open at its root, closed in its body. */
export function testKindSchemaOf(params: {
	kind: string
	version: number
	visibility: 'local' | 'shared'
	body: JsonSchema
}): JsonSchema {
	const { kind, version, visibility, body } = params
	return {
		type: 'object',
		required: ['kind', 'kindVersion', 'visibility', 'subject', 'body'],
		properties: {
			kind: { const: kind },
			kindVersion: { const: version },
			visibility: { const: visibility },
			subject: { type: 'object', properties: { kind: { enum: ['lot'] } } },
			body,
		},
	}
}

export const NOTE_SCHEMA = testKindSchemaOf({
	kind: 'note',
	version: 1,
	visibility: 'shared',
	body: NOTE_BODY,
})

export const NOTE_V2_SCHEMA = testKindSchemaOf({
	kind: 'note',
	version: 2,
	visibility: 'shared',
	body: NOTE_BODY,
})

export const MEMO_SCHEMA = testKindSchemaOf({
	kind: 'memo',
	version: 1,
	visibility: 'local',
	body: NOTE_BODY,
})

export const LINK_SCHEMA = testKindSchemaOf({
	kind: 'link',
	version: 1,
	visibility: 'shared',
	body: {
		type: 'object',
		required: ['link'],
		additionalProperties: false,
		properties: { link: REFERENCE_REF },
	},
})

export const TEST_KINDS: KindRegistry = {
	note: { 1: NOTE_SCHEMA },
	memo: { 1: MEMO_SCHEMA },
	link: { 1: LINK_SCHEMA },
}

export const STAMP: RecordStamp = {
	id: '01MAS3HPG0000G40R40M30E209',
	writtenAt: '2026-12-26T12:00:00.000Z',
}

export const NOTE_DRAFT: RecordDraft = {
	stamp: STAMP,
	kind: 'note',
	subject: { kind: 'lot', id: '0001-a-lot' },
	author: { actor: 'role:builder', via: null },
	parents: [],
	supersedes: [],
	body: { title: 'A note' },
}

export const QUIET_CHECKS: RecordChecks = {
	text: function noLabel() {
		return undefined
	},
	path: function noLabel() {
		return undefined
	},
}

export const PRIVATE_REPOSITORIES: Repositories = {
	own: 'private',
	visibilityOf: function notKnown() {
		return undefined
	},
}
