/** A draft of a known kind gives the whole record (E1, E2). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { schemaFaultsOf } from '../json-schema/schema-faults.ts'
import {
	NOTE_DRAFT,
	NOTE_SCHEMA,
	NOTE_V2_SCHEMA,
	PRIVATE_REPOSITORIES,
	QUIET_CHECKS,
	TEST_KINDS,
	TEXT_REF,
	testKindSchemaOf,
} from './__tests__/test-kinds.constants.ts'
import { composeRecord } from './compose-record.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema } from '../json-schema/json-schema.types.ts'
import type { ComposeRecordResult } from './records.types.ts'

const NOTE_RECORD = {
	envelope: 1,
	id: '01MAS3HPG0000G40R40M30E209',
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

const COMPOSE = {
	draft: NOTE_DRAFT,
	registry: TEST_KINDS,
	checks: QUIET_CHECKS,
	repositories: PRIVATE_REPOSITORIES,
}

function envelopeSchema(): JsonSchema {
	const file = join(import.meta.dirname, 'record-envelope.schema.json')
	return JSON.parse(readFileSync(file, 'utf8')) as JsonSchema
}

/** The faults of a composed record against both schemas. */
function faultsAgainstBoth(composed: ComposeRecordResult): unknown {
	const envelope = envelopeSchema()
	const schemas = { 'record-envelope.schema.json': envelope, 'note-1.schema.json': NOTE_SCHEMA }
	const value = composed.ok ? composed.record : undefined
	return {
		envelope: schemaFaultsOf({ value, schema: envelope, schemas }),
		kind: schemaFaultsOf({ value, schema: NOTE_SCHEMA, schemas }),
	}
}

describe('composeRecord', () => {
	it('E1: a note draft → the whole record', () => {
		expect(composeRecord(COMPOSE)).toEqual({ ok: true, record: NOTE_RECORD })
	})

	it('E1: the composed record → holds against the envelope schema and its kind schema', () => {
		expect(faultsAgainstBoth(composeRecord(COMPOSE))).toEqual({ envelope: [], kind: [] })
	})

	it('E1: a draft of a person’s agent with every author field → kept as given', () => {
		const author = {
			actor: 'role:builder',
			onBehalfOf: 'role:lot-session',
			via: {
				runner: 'host' as const,
				servedTier: 'standard' as const,
				sessionTag: '0123456789abcdef',
			},
		}

		expect(composeRecord({ ...COMPOSE, draft: { ...NOTE_DRAFT, author } })).toEqual({
			ok: true,
			record: { ...NOTE_RECORD, author },
		})
	})

	it('E2: a kind registered at 1 and 2 → composed at 2', () => {
		const registry = { note: { 1: NOTE_SCHEMA, 2: NOTE_V2_SCHEMA } }

		expect(composeRecord({ ...COMPOSE, registry })).toEqual({
			ok: true,
			record: { ...NOTE_RECORD, kindVersion: 2 },
		})
	})

	it('E2: a kind registered at 2 and 10 → composed at 10, the newest by number', () => {
		const note10 = testKindSchemaOf({
			kind: 'note',
			version: 10,
			visibility: 'shared',
			body: {
				type: 'object',
				additionalProperties: false,
				properties: { title: TEXT_REF },
			},
		})
		const registry = { note: { 10: note10, 2: NOTE_V2_SCHEMA } }

		expect(composeRecord({ ...COMPOSE, registry })).toEqual({
			ok: true,
			record: { ...NOTE_RECORD, kindVersion: 10 },
		})
	})

	it('E1: a memo draft → the visibility of its kind, local', () => {
		expect(composeRecord({ ...COMPOSE, draft: { ...NOTE_DRAFT, kind: 'memo' } })).toEqual({
			ok: true,
			record: { ...NOTE_RECORD, kind: 'memo', visibility: 'local' },
		})
	})
})
