/** The display reader: each record, or a card for what it does not know (D1, D2c, O1, S1). */
import {
	NOTE_SCHEMA,
	TEST_KINDS,
	TEXT_REF,
	testKindSchemaOf,
} from './__tests__/test-kinds.constants.ts'
import { readForDisplay } from './read-records.ts'

import { describe, expect, it } from 'vitest'

import type { StoredRecord } from './records.types.ts'

const FIRST = '01MAS3HPG00000000000000001'
const SECOND = '01MAS3HPG00000000000000002'
const THIRD = '01MAS3HPG00000000000000003'
const TARGET = '01MAS3HPG0ZZZZZZZZZZZZZZZZ'

const HEAD = {
	subject: { kind: 'lot', id: '0001-a-lot' },
	author: { actor: 'role:builder', via: null },
	writtenAt: '2026-12-26T12:00:00.000Z',
}

const NOTE = {
	...HEAD,
	envelope: 1,
	id: FIRST,
	kind: 'note',
	kindVersion: 1,
	parents: [],
	supersedes: [],
	visibility: 'shared',
	body: { title: 'A note' },
}

function storedOf(record: { kind: string; id: string }, position: number): StoredRecord {
	const { kind, id } = record
	return { position, path: `records/${kind}/${id.slice(0, 4)}/${id}.json`, value: record }
}

const CARD = { type: 'card', kind: 'note', id: FIRST, head: HEAD, faults: [], superseded: false }

/** A note kind at 1 and 2, the newer one asking a field the older lacks. */
const TWO_VERSIONS = {
	note: {
		1: NOTE_SCHEMA,
		2: testKindSchemaOf({
			kind: 'note',
			version: 2,
			visibility: 'shared',
			body: {
				type: 'object',
				required: ['summary'],
				additionalProperties: false,
				properties: { summary: TEXT_REF },
			},
		}),
	},
}

describe('readForDisplay', () => {
	it.each<{ name: string; value: typeof NOTE | Record<string, unknown>; entry: unknown }>([
		{
			name: 'a known record → the record',
			value: NOTE,
			entry: { type: 'record', record: NOTE, superseded: false },
		},
		{
			name: 'an unknown field in the author → the record (D2c)',
			value: { ...NOTE, author: { actor: 'role:builder', via: null, agentPin: 'a-pin' } },
			entry: {
				type: 'record',
				record: { ...NOTE, author: { actor: 'role:builder', via: null, agentPin: 'a-pin' } },
				superseded: false,
			},
		},
		{
			name: 'an unknown field in a body list item → the record (D2c)',
			value: { ...NOTE, body: { title: 'A note', items: [{ text: 'here', later: 1 }] } },
			entry: {
				type: 'record',
				record: { ...NOTE, body: { title: 'A note', items: [{ text: 'here', later: 1 }] } },
				superseded: false,
			},
		},
		{
			name: 'an envelope above 1 → a card of a newer cli, with what the path tells',
			value: { ...NOTE, envelope: 2 },
			entry: { ...CARD, card: 'newer', head: null },
		},
		{
			name: 'a kind version above the known ones → a card with subject, author and time',
			value: { ...NOTE, kindVersion: 2, body: { other: 1 } },
			entry: { ...CARD, card: 'newer' },
		},
		{
			name: 'an unknown kind → a card',
			value: { ...NOTE, kind: 'letter' },
			entry: { ...CARD, card: 'unknown-kind', kind: 'letter' },
		},
		{
			name: 'an unknown field in the body → the record (D2c)',
			value: { ...NOTE, body: { title: 'A note', later: 1 } },
			entry: {
				type: 'record',
				record: { ...NOTE, body: { title: 'A note', later: 1 } },
				superseded: false,
			},
		},
		{
			name: 'an unknown field in the envelope → the record (D2c)',
			value: { ...NOTE, later: 1 },
			entry: { type: 'record', record: { ...NOTE, later: 1 }, superseded: false },
		},
		{
			name: 'a record missing a body field → a damaged card naming it',
			value: { ...NOTE, body: {} },
			entry: {
				...CARD,
				card: 'damaged',
				head: null,
				faults: [{ field: 'body.title', why: 'missing' }],
			},
		},
		{
			name: 'an agent with nobody it acts for → a damaged card',
			value: { ...NOTE, author: { actor: 'role:builder', via: { runner: 'host' } } },
			entry: {
				...CARD,
				card: 'damaged',
				head: null,
				faults: [{ field: 'author.onBehalfOf', why: 'missing, required when via is not null' }],
			},
		},
		{
			name: 'a kind version below the known ones → damaged',
			value: { ...NOTE, kindVersion: 0 },
			entry: {
				...CARD,
				card: 'damaged',
				head: null,
				faults: [{ field: 'kindVersion', why: 'below minimum' }],
			},
		},
	])('D1: $name', ({ value, entry }) => {
		const records = [storedOf(value as typeof NOTE, 0)]

		expect(readForDisplay({ records, registry: TEST_KINDS })).toEqual([entry])
	})

	it('D1: a public reference to a private repository → the record, the display reader judges none', () => {
		const link = { record: SECOND, repository: TARGET, repositoryVisibility: 'private' }
		const record = { ...NOTE, kind: 'link', body: { link } }

		expect(readForDisplay({ records: [storedOf(record, 0)], registry: TEST_KINDS })).toEqual([
			{ type: 'record', record, superseded: false },
		])
	})

	it('D1: a path that is no record’s → a damaged card', () => {
		const records = [{ position: 0, path: 'records/README', value: NOTE }]

		expect(readForDisplay({ records, registry: TEST_KINDS })).toEqual([
			{
				type: 'card',
				card: 'damaged',
				kind: '',
				id: '',
				head: null,
				faults: [{ field: 'path', why: 'not the path of a record' }],
				superseded: false,
			},
		])
	})

	it('D1: an older known version of a kind → the record', () => {
		const records = [storedOf(NOTE, 0)]

		expect(readForDisplay({ records, registry: TWO_VERSIONS })).toEqual([
			{ type: 'record', record: NOTE, superseded: false },
		])
	})

	it('O1: at one position, a parent sorting after its child → parent first', () => {
		const parent = { ...NOTE, id: SECOND }
		const child = { ...NOTE, id: FIRST, parents: [SECOND] }
		const records = [storedOf(child, 0), storedOf(parent, 0)]

		expect(readForDisplay({ records, registry: TEST_KINDS })).toEqual([
			{ type: 'record', record: parent, superseded: false },
			{ type: 'record', record: child, superseded: false },
		])
	})

	it('O1: written times going backwards, positions in reverse → by position', () => {
		const late = { ...NOTE, id: FIRST, writtenAt: '2026-12-26T09:00:00.000Z' }
		const early = { ...NOTE, id: SECOND, writtenAt: '2026-12-26T11:00:00.000Z' }
		const records = [storedOf(late, 1), storedOf(early, 0)]

		expect(readForDisplay({ records, registry: TEST_KINDS })).toEqual([
			{ type: 'record', record: early, superseded: false },
			{ type: 'record', record: late, superseded: false },
		])
	})

	it('S1: A, then B superseding A → A marked superseded, B not', () => {
		const later = { ...NOTE, id: SECOND, supersedes: [FIRST] }
		const records = [storedOf(NOTE, 0), storedOf(later, 1)]

		expect(readForDisplay({ records, registry: TEST_KINDS })).toEqual([
			{ type: 'record', record: NOTE, superseded: true },
			{ type: 'record', record: later, superseded: false },
		])
	})

	it('S1: named by an earlier record only → not superseded', () => {
		const earlier = { ...NOTE, id: SECOND, supersedes: [THIRD] }
		const later = { ...NOTE, id: THIRD }
		const records = [storedOf(earlier, 0), storedOf(later, 1)]

		expect(readForDisplay({ records, registry: TEST_KINDS })).toEqual([
			{ type: 'record', record: earlier, superseded: false },
			{ type: 'record', record: later, superseded: false },
		])
	})

	it('S1: superseded by a record of a newer kind version → marked, the newer one a card', () => {
		const later = { ...NOTE, id: SECOND, kindVersion: 2, supersedes: [FIRST] }
		const records = [storedOf(NOTE, 0), storedOf(later, 1)]

		expect(readForDisplay({ records, registry: TEST_KINDS })).toEqual([
			{ type: 'record', record: NOTE, superseded: true },
			{ ...CARD, card: 'newer', id: SECOND },
		])
	})
})
