/** The judging reader refuses what it cannot understand of the kinds it reads (D2-D4, D2b, D2c, S1). */
import {
	NOTE_SCHEMA,
	TEST_KINDS,
	TEXT_REF,
	testKindSchemaOf,
} from './__tests__/test-kinds.constants.ts'
import { readForJudge } from './read-records.ts'

import { describe, expect, it } from 'vitest'

import type { JudgeFault, Repositories, StoredRecord } from './records.types.ts'

const FIRST = '01MAS3HPG00000000000000001'
const SECOND = '01MAS3HPG00000000000000002'
const TARGET = '01MAS3HPG0ZZZZZZZZZZZZZZZZ'
const UPGRADE = 'newer than this cli reads: upgrade the cli'
const REFUSED = 'a repository not known public cannot be referred to from one not declared private'

const NOTE = {
	envelope: 1,
	id: FIRST,
	kind: 'note',
	kindVersion: 1,
	subject: { kind: 'lot', id: '0001-a-lot' },
	author: { actor: 'role:builder', via: null },
	writtenAt: '2026-12-26T12:00:00.000Z',
	parents: [],
	supersedes: [],
	visibility: 'shared',
	body: { title: 'A note' },
}

/** What a case stores: a record's kind and id, and any other keys. */
type Value = { kind: string; id: string } & Record<string, unknown>

function linkOf(word: 'public' | 'private') {
	const link = { record: FIRST, repository: TARGET, repositoryVisibility: word }
	return { ...NOTE, id: SECOND, kind: 'link', body: { link } }
}

function storedOf(record: { kind: string; id: string }, position: number): StoredRecord {
	const { kind, id } = record
	return { position, path: `records/${kind}/${id.slice(0, 4)}/${id}.json`, value: record }
}

function repositoriesOf(target: Repositories['own']): Repositories {
	return {
		own: 'public',
		visibilityOf: function declared() {
			return target
		},
	}
}

function judgeParamsOf(params: {
	records: readonly StoredRecord[]
	reads: readonly string[]
	target: Repositories['own']
}) {
	const { records, reads, target } = params
	return { records, reads, registry: TEST_KINDS, repositories: repositoriesOf(target) }
}

function accepted(...records: unknown[]) {
	return {
		ok: true,
		records: records.map(function notSuperseded(record) {
			return { record, superseded: false }
		}),
	}
}

function refused(...faults: JudgeFault[]) {
	return { ok: false, faults }
}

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

describe('readForJudge', () => {
	it.each<{ name: string; value: Value; answer: unknown }>([
		{ name: 'a known record → the record', value: NOTE, answer: accepted(NOTE) },
		{
			name: 'an envelope above 1 → refused',
			value: { ...NOTE, envelope: 2 },
			answer: refused({ id: FIRST, field: 'envelope', why: UPGRADE }),
		},
		{
			name: 'an envelope above 1 of a kind it does not read → refused',
			value: { ...NOTE, kind: 'memo', envelope: 2 },
			answer: refused({ id: FIRST, field: 'envelope', why: UPGRADE }),
		},
		{
			name: 'a newer kind version of a kind it reads → refused',
			value: { ...NOTE, kindVersion: 2 },
			answer: refused({ id: FIRST, field: 'kindVersion', why: UPGRADE }),
		},
		{
			name: 'an envelope above 1 of an unknown kind → refused',
			value: { ...NOTE, kind: 'letter', envelope: 2 },
			answer: refused({ id: FIRST, field: 'envelope', why: UPGRADE }),
		},
		{
			name: 'an unknown field in the author → the record (D2c)',
			value: { ...NOTE, author: { actor: 'role:builder', via: null, agentPin: 'a-pin' } },
			answer: accepted({
				...NOTE,
				author: { actor: 'role:builder', via: null, agentPin: 'a-pin' },
			}),
		},
		{
			name: 'an unknown field in a body list item → the record (D2c)',
			value: { ...NOTE, body: { title: 'A note', items: [{ text: 'here', later: 1 }] } },
			answer: accepted({
				...NOTE,
				body: { title: 'A note', items: [{ text: 'here', later: 1 }] },
			}),
		},
		{ name: 'an unknown kind → left out', value: { ...NOTE, kind: 'letter' }, answer: accepted() },
		{
			name: 'an unknown field in the body → the record (D2c)',
			value: { ...NOTE, body: { title: 'A note', later: 1 } },
			answer: accepted({ ...NOTE, body: { title: 'A note', later: 1 } }),
		},
		{
			name: 'an unknown field in the envelope → the record (D2c)',
			value: { ...NOTE, later: 1 },
			answer: accepted({ ...NOTE, later: 1 }),
		},
		{
			name: 'a record that breaks its schema → refused, naming it and the fault',
			value: { ...NOTE, body: {} },
			answer: refused({ id: FIRST, field: 'body.title', why: 'missing' }),
		},
	])('D2: $name', ({ value, answer }) => {
		const records = [storedOf(value, 0)]

		expect(readForJudge(judgeParamsOf({ records, reads: ['note'], target: 'private' }))).toEqual(
			answer,
		)
	})

	it.each<{ name: string; value: Value }>([
		{ name: 'sound', value: linkOf('public') },
		{ name: 'damaged', value: { ...linkOf('public'), body: {} } },
		{ name: 'with a refused reference', value: linkOf('private') },
		{ name: 'of a newer kind version', value: { ...linkOf('public'), kindVersion: 2 } },
	])('D2b: a link it does not read, $name → left out, the note answered', ({ value }) => {
		const records = [storedOf(NOTE, 0), storedOf(value, 1)]

		expect(readForJudge(judgeParamsOf({ records, reads: ['note'], target: undefined }))).toEqual(
			accepted(NOTE),
		)
	})

	it('D2b: a link path whose value is no object, not read → left out, the note answered', () => {
		const path = `records/link/${SECOND.slice(0, 4)}/${SECOND}.json`
		const records = [storedOf(NOTE, 0), { position: 1, path, value: null }]

		expect(readForJudge(judgeParamsOf({ records, reads: ['note'], target: undefined }))).toEqual(
			accepted(NOTE),
		)
	})

	it('D2: a note’s path whose value says memo → refused, the path names the kind', () => {
		const path = `records/note/${FIRST.slice(0, 4)}/${FIRST}.json`
		const records = [{ position: 0, path, value: { ...NOTE, kind: 'memo' } }]

		expect(readForJudge(judgeParamsOf({ records, reads: ['note'], target: undefined }))).toEqual(
			refused({ id: FIRST, field: 'kind', why: 'not the const' }),
		)
	})

	it('D2: an older known version of a kind → the record', () => {
		const records = [storedOf(NOTE, 0)]
		const params = judgeParamsOf({ records, reads: ['note'], target: undefined })

		expect(readForJudge({ ...params, registry: TWO_VERSIONS })).toEqual(accepted(NOTE))
	})

	it('D4: a private repository, a stored public → private reference → accepted', () => {
		const records = [storedOf(linkOf('private'), 0)]
		const params = judgeParamsOf({ records, reads: ['link'], target: 'private' })
		const repositories = { ...params.repositories, own: 'private' as const }

		expect(readForJudge({ ...params, repositories })).toEqual(accepted(linkOf('private')))
	})

	it('D3: two faults → both named, the oldest first', () => {
		const older = { ...NOTE, id: SECOND, body: {} }
		const newer = { ...NOTE, id: FIRST, envelope: 2 }
		const records = [storedOf(newer, 1), storedOf(older, 0)]

		expect(readForJudge(judgeParamsOf({ records, reads: ['note'], target: undefined }))).toEqual(
			refused(
				{ id: SECOND, field: 'body.title', why: 'missing' },
				{ id: FIRST, field: 'envelope', why: UPGRADE },
			),
		)
	})

	it.each<{ target: Repositories['own']; word: 'public' | 'private' }>([
		{ target: 'private', word: 'public' },
		{ target: undefined, word: 'private' },
	])('D4: a public repository, target $target, stored $word → refused', ({ target, word }) => {
		const records = [storedOf(linkOf(word), 0)]

		expect(readForJudge(judgeParamsOf({ records, reads: ['link'], target }))).toEqual(
			refused({ id: SECOND, field: 'body.link.repository', why: REFUSED }),
		)
	})

	it.each<{ target: Repositories['own']; word: 'public' | 'private' }>([
		{ target: undefined, word: 'public' },
		{ target: 'public', word: 'private' },
	])('D4: a public repository, target $target, stored $word → accepted', ({ target, word }) => {
		const records = [storedOf(linkOf(word), 0)]

		expect(readForJudge(judgeParamsOf({ records, reads: ['link'], target }))).toEqual(
			accepted(linkOf(word)),
		)
	})

	it('D2: a path that is no record’s → refused', () => {
		const records = [{ position: 0, path: 'records/README', value: NOTE }]

		expect(readForJudge(judgeParamsOf({ records, reads: ['note'], target: undefined }))).toEqual(
			refused({ id: '', field: 'path', why: 'not the path of a record' }),
		)
	})

	it('D2: a kind it reads that the registry does not hold → refused', () => {
		expect(
			readForJudge(judgeParamsOf({ records: [], reads: ['letter'], target: undefined })),
		).toEqual(refused({ id: '', field: 'reads', why: 'unknown kind' }))
	})

	it('S1: A, then B superseding A → A marked superseded, B not', () => {
		const later = { ...NOTE, id: SECOND, supersedes: [FIRST] }
		const records = [storedOf(later, 1), storedOf(NOTE, 0)]

		expect(readForJudge(judgeParamsOf({ records, reads: ['note'], target: undefined }))).toEqual({
			ok: true,
			records: [
				{ record: NOTE, superseded: true },
				{ record: later, superseded: false },
			],
		})
	})
})
