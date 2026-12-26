/** The marked values of a record, and the checks a shared one passes before it exists (T1-T5). */
import {
	NOTE_DRAFT,
	NOTE_SCHEMA,
	PATH_REF,
	PRIVATE_REPOSITORIES,
	QUIET_CHECKS,
	TEST_KINDS,
	TEXT_REF,
} from './__tests__/test-kinds.constants.ts'
import { composeRecord } from './compose-record.ts'
import { markedValuesOf } from './marked-values.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema } from '../json-schema/json-schema.types.ts'
import type {
	ComposeRecordParams,
	ComposeRecordResult,
	MarkedDef,
	MarkedValue,
	RecordChecks,
	RecordDraft,
} from './records.types.ts'

const NOTE_VALUE = {
	body: { title: 'one', items: [{ text: 'two', at: 'src/a.ts' }, { text: 'three' }] },
}

/** A schema that reaches its marks through a local def, a map, a union and an `allOf`. */
const NESTED_SCHEMA: JsonSchema = {
	type: 'object',
	$defs: { entry: { type: 'object', properties: { text: TEXT_REF } } },
	properties: {
		entry: { $ref: '#/$defs/entry' },
		byName: { type: 'object', additionalProperties: TEXT_REF },
		maybe: { oneOf: [{ type: 'null' }, PATH_REF] },
	},
	allOf: [{ type: 'object', properties: { last: TEXT_REF } }],
}

const WITH_ITEMS = {
	title: 'A note',
	items: [{ text: 'first' }, { text: 'marked-word' }],
}

function labelsMarkedWord(value: string): string | undefined {
	return value.includes('marked-word') ? 'a forbidden word' : undefined
}

function paramsOf(params: { draft: RecordDraft; checks: RecordChecks }): ComposeRecordParams {
	return { ...params, registry: TEST_KINDS, repositories: PRIVATE_REPOSITORIES }
}

/** The body of a composed record, or the refusal whole. */
function answerOf(composed: ComposeRecordResult): unknown {
	return composed.ok ? { ok: true, body: composed.record.body } : composed
}

describe('markedValuesOf', () => {
	it.each<{
		name: string
		record: unknown
		schema: JsonSchema
		def: MarkedDef
		marked: readonly MarkedValue[]
	}>([
		{
			name: 'the texts of a note, those of its list items too',
			record: NOTE_VALUE,
			schema: NOTE_SCHEMA,
			def: 'text',
			marked: [
				{ path: ['body', 'title'], value: 'one' },
				{ path: ['body', 'items', 0, 'text'], value: 'two' },
				{ path: ['body', 'items', 1, 'text'], value: 'three' },
			],
		},
		{
			name: 'the paths of a note',
			record: NOTE_VALUE,
			schema: NOTE_SCHEMA,
			def: 'path',
			marked: [{ path: ['body', 'items', 0, 'at'], value: 'src/a.ts' }],
		},
		{
			name: 'texts behind a local def, a map and an allOf part',
			record: { entry: { text: 'a' }, byName: { one: 'b' }, maybe: null, last: 'c' },
			schema: NESTED_SCHEMA,
			def: 'text',
			marked: [
				{ path: ['entry', 'text'], value: 'a' },
				{ path: ['byName', 'one'], value: 'b' },
				{ path: ['last'], value: 'c' },
			],
		},
		{
			name: 'a path inside a union',
			record: { maybe: 'src/b.ts' },
			schema: NESTED_SCHEMA,
			def: 'path',
			marked: [{ path: ['maybe'], value: 'src/b.ts' }],
		},
		{
			name: 'a union holding null, so no path',
			record: { maybe: null },
			schema: NESTED_SCHEMA,
			def: 'path',
			marked: [],
		},
		{
			name: 'a text behind a local def whose name is escaped in its $ref',
			record: { entry: { text: 'a' } },
			schema: {
				type: 'object',
				$defs: { 'a/b': { type: 'object', properties: { text: TEXT_REF } } },
				properties: { entry: { $ref: '#/$defs/a~1b' } },
			},
			def: 'text',
			marked: [{ path: ['entry', 'text'], value: 'a' }],
		},
	])('$name → each with its path', ({ record, schema, def, marked }) => {
		expect(markedValuesOf({ record, schema, def })).toEqual(marked)
	})

	it('a $ref naming no def → throws, never no marks', () => {
		const schema = { type: 'object', properties: { entry: { $ref: '#/$defs/absent' } } }

		expect(function marks() {
			return markedValuesOf({ record: { entry: 'a' }, schema, def: 'text' })
		}).toThrow('names no def absent')
	})
})

describe('composeRecord and marked values', () => {
	it('T1: a shared text the check labels, in a list item → refused with the field and the label, not the text', () => {
		const checks = { ...QUIET_CHECKS, text: labelsMarkedWord }

		expect(
			answerOf(composeRecord(paramsOf({ draft: { ...NOTE_DRAFT, body: WITH_ITEMS }, checks }))),
		).toEqual({
			ok: false,
			faults: [{ field: 'body.items[1].text', why: 'public text: a forbidden word' }],
		})
	})

	it('T1: a label holding replacement signs → told as it is', () => {
		const checks = {
			...QUIET_CHECKS,
			text: function labels() {
				return 'a $& word $1'
			},
		}

		expect(answerOf(composeRecord(paramsOf({ draft: NOTE_DRAFT, checks })))).toEqual({
			ok: false,
			faults: [{ field: 'body.title', why: 'public text: a $& word $1' }],
		})
	})

	it('T2: a check that throws → refused, saying the text was not checked', () => {
		const checks = {
			...QUIET_CHECKS,
			text: function broken(): string | undefined {
				throw new Error('the word list cannot be read')
			},
		}

		expect(answerOf(composeRecord(paramsOf({ draft: NOTE_DRAFT, checks })))).toEqual({
			ok: false,
			faults: [{ field: 'body.title', why: 'not checked: the check failed' }],
		})
	})

	it('T3: a local record with the same text → composed, no check asked', () => {
		const asked: string[] = []
		const checks = {
			text: function records(value: string) {
				asked.push(value)
				return labelsMarkedWord(value)
			},
			path: function records(value: string) {
				asked.push(value)
				return undefined
			},
		}
		const body = { title: 'marked-word', items: [{ text: 'marked-word', at: 'src/a.ts' }] }
		const draft = { ...NOTE_DRAFT, kind: 'memo', body }

		expect({ composed: answerOf(composeRecord(paramsOf({ draft, checks }))), asked }).toEqual({
			composed: { ok: true, body },
			asked: [],
		})
	})

	it.each(['src/a.ts:12', 'src/a.ts', 'doc/a..b.md'])('T4: the path %s → composed', (at) => {
		const body = { title: 'A note', items: [{ text: 'here', at }] }

		expect(
			answerOf(composeRecord(paramsOf({ draft: { ...NOTE_DRAFT, body }, checks: QUIET_CHECKS }))),
		).toEqual({
			ok: true,
			body,
		})
	})

	it.each([
		'/etc/a',
		'../a',
		'~/a',
		'src/../../a',
		'src/..',
		'src/~/a',
		'https://example.test/a',
		'file:/x',
		'git@example.test:x',
		'a.ts:12:zz',
		'a.ts:zz',
		'src/a\tb',
		'src/a\u0000b',
		'src/a\u009fb',
		'src/a\u2028b',
		'src/a\u2029b',
		' /etc/a',
		'see /Users/x/a',
		'see ~/a',
		'a\u202eb',
		'a\u2066b',
		'src /a',
		'src/ a',
		'see ~x/a',
		'`/Users/x/a`',
		'(/Users/x/a.ts)',
		'"~/a"',
		'=/Users/x/a',
		'a,/Users/x/a',
		'src//Users/x/a',
		'\u200b/Users/x/a.ts',
		'[/Users/x/a',
	])('T4: the path %j → refused', (at) => {
		const body = { title: 'A note', items: [{ text: 'here', at }] }

		expect(
			answerOf(composeRecord(paramsOf({ draft: { ...NOTE_DRAFT, body }, checks: QUIET_CHECKS }))),
		).toEqual({
			ok: false,
			faults: [{ field: 'body.items[0].at', why: 'does not match pattern' }],
		})
	})

	it('T4: the edge of the path def → a space and a dot folder in, a ~ and a second colon out', () => {
		const paths = ['doc/my file.md', '.github/ci.yml', 'src/~a.ts', 'src/b.ts:12', 'src/b.ts:12:zz']

		expect(
			paths.map(function composes(at) {
				const body = { title: 'A note', items: [{ text: 'here', at }] }
				const draft = { ...NOTE_DRAFT, body }
				return composeRecord(paramsOf({ draft, checks: QUIET_CHECKS })).ok
			}),
		).toEqual([true, true, false, true, false])
	})

	it('T4: brackets inside folder names in, a bracket before a root out', () => {
		const paths = ['app/(group)/[id]/page.ts', 'Program Files (x86)/a', '[/a']

		expect(
			paths.map(function composes(at) {
				const body = { title: 'A note', items: [{ text: 'here', at }] }
				const draft = { ...NOTE_DRAFT, body }
				return composeRecord(paramsOf({ draft, checks: QUIET_CHECKS })).ok
			}),
		).toEqual([true, true, false])
	})

	it('T4: spaces inside names in; a ~, a last .. with a line and a leading space out', () => {
		const paths = [
			'my dir/a b.md',
			'.github/ci.yml',
			'src/~a.ts',
			'a..b.md',
			'src/b.ts:12',
			'src/~',
			'a/..:3',
			' src/a.ts',
		]

		expect(
			paths.map(function composes(at) {
				const body = { title: 'A note', items: [{ text: 'here', at }] }
				const draft = { ...NOTE_DRAFT, body }
				return composeRecord(paramsOf({ draft, checks: QUIET_CHECKS })).ok
			}),
		).toEqual([true, true, false, true, true, false, false, false])
	})

	it('T5: a shared path the path check labels → refused with the field and the label', () => {
		const checks = { ...QUIET_CHECKS, path: labelsMarkedWord }
		const body = { title: 'A note', items: [{ text: 'here', at: 'src/marked-word.ts' }] }

		expect(answerOf(composeRecord(paramsOf({ draft: { ...NOTE_DRAFT, body }, checks })))).toEqual({
			ok: false,
			faults: [{ field: 'body.items[0].at', why: 'public text: a forbidden word' }],
		})
	})

	it('T5: a note with a path → the text check is asked for the texts only, the path check for the path', () => {
		const texts: string[] = []
		const paths: string[] = []
		const checks = {
			text: function records(value: string) {
				texts.push(value)
				return undefined
			},
			path: function records(value: string) {
				paths.push(value)
				return undefined
			},
		}
		const body = { title: 'A note', items: [{ text: 'here', at: 'src/a.ts' }] }
		const draft = { ...NOTE_DRAFT, body }

		expect(answerOf(composeRecord(paramsOf({ draft, checks })))).toEqual({ ok: true, body })
		expect({ texts, paths }).toEqual({ texts: ['A note', 'here'], paths: ['src/a.ts'] })
	})
})
