/** The kinds the cli ships hold the forms a kind schema takes (K1). */
import {
	NOTE_DRAFT,
	PRIVATE_REPOSITORIES,
	QUIET_CHECKS,
	STAMP,
} from '../__tests__/test-kinds.constants.ts'
import { composeRecord, visibilityOfKind } from '../compose-record.ts'
import { kindRegistryFaultsOf, newestKindOf } from '../kind-registry.ts'
import { RECORD_KINDS } from './record-kinds.constants.ts'

import { describe, expect, it } from 'vitest'

const SHA256 = 'a'.repeat(64)
const COMMIT = 'b'.repeat(40)
const MONTH = { kind: 'runs', id: '2026-12' }

const TOKENS = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4, total: 10 }
const END = {
	state: 'failed',
	outcome: 'stopped',
	servedModels: ['model-a-1'],
	tokens: TOKENS,
	exactness: 'exact',
}
const BODY = {
	judgement: 'design-facts',
	kindHash: SHA256,
	side: 'lot',
	inputs: [
		{ what: 'file', hash: SHA256 },
		{ what: 'head', hash: COMMIT, changed: true },
	],
	askedTier: 'strong',
	setModel: 'model-a-1',
	end: END,
}

function composedRunOf(params: {
	body: Record<string, unknown>
	subject?: { kind: string; id: string }
}) {
	const { body, subject = MONTH } = params
	return composeRecord({
		draft: {
			...NOTE_DRAFT,
			kind: 'judgement-run',
			subject,
			author: { actor: 'role:runner', via: null },
			body,
		},
		registry: RECORD_KINDS,
		checks: QUIET_CHECKS,
		repositories: PRIVATE_REPOSITORIES,
	})
}

/** The whole record of a run with this body. */
function runRecordOf(body: Record<string, unknown>) {
	return {
		envelope: 1,
		id: STAMP.id,
		kind: 'judgement-run',
		kindVersion: 1,
		subject: MONTH,
		author: { actor: 'role:runner', via: null },
		writtenAt: STAMP.writtenAt,
		parents: [],
		supersedes: [],
		visibility: 'local',
		body,
	}
}

function bodyWithoutEnd() {
	const { end: _end, ...body } = structuredClone(BODY)
	return body
}

function bodyWithTwoParts() {
	return {
		...structuredClone(BODY),
		end: { ...structuredClone(END), tokens: { input: 1, output: 2 }, exactness: 'atLeast' },
	}
}

function bodyHashed(hash: string) {
	return { ...BODY, inputs: [{ what: 'claim', hash }] }
}

describe('the record kinds the cli ships', () => {
	it('every shipped kind → its newest version, no form fault', () => {
		const versions = Object.fromEntries(
			Object.keys(RECORD_KINDS).map(function versionOf(kind) {
				return [kind, newestKindOf({ registry: RECORD_KINDS, kind })?.version]
			}),
		)

		expect({ versions, faults: kindRegistryFaultsOf({ registry: RECORD_KINDS }) }).toEqual({
			versions: { handoff: 1, 'judgement-run': 1 },
			faults: [],
		})
	})

	it('the judgement run → registered as local', () => {
		const newest = newestKindOf({ registry: RECORD_KINDS, kind: 'judgement-run' })

		expect(newest && visibilityOfKind(newest.schema)).toBe('local')
	})
})

describe('a judgement run record', () => {
	it.each([
		{
			name: 'a body key nobody knows',
			body: { ...BODY, session: 'one' },
			field: 'body.session',
			why: 'unknown key',
		},
		{
			name: 'a file name for a hash',
			body: bodyHashed('notes.md'),
			field: 'body.inputs[0].hash',
			why: 'does not match pattern',
		},
		{
			name: 'a model name with a slash',
			body: { ...BODY, end: { ...END, servedModels: ['vendor/model'] } },
			field: 'body.end.servedModels[0]',
			why: 'does not match pattern',
		},
		{
			name: 'an outcome nobody knows',
			body: { ...BODY, end: { ...END, outcome: 'unheard-of' } },
			field: 'body.end.outcome',
			why: 'not in enum',
		},
		{
			name: 'a negative count',
			body: { ...BODY, end: { ...END, tokens: { ...TOKENS, input: -1 } } },
			field: 'body.end.tokens.input',
			why: 'below minimum',
		},
	])('$name → one fault, at its field', ({ body, field, why }) => {
		expect(composedRunOf({ body })).toEqual({ ok: false, faults: [{ field, why }] })
	})

	it('a subject id that is no month → one fault, at its field', () => {
		expect(composedRunOf({ body: BODY, subject: { kind: 'runs', id: 'december' } })).toEqual({
			ok: false,
			faults: [{ field: 'subject.id', why: 'does not match pattern' }],
		})
	})

	it.each([
		{ name: 'without an end', bodyOf: bodyWithoutEnd },
		{ name: 'whose tokens hold two parts', bodyOf: bodyWithTwoParts },
	])('a judgement run $name → composed as given, no part added', ({ bodyOf }) => {
		expect(composedRunOf({ body: bodyOf() })).toStrictEqual({
			ok: true,
			record: runRecordOf(bodyOf()),
		})
	})

	it.each([{ digits: 40 }, { digits: 64 }])(
		'an input named by a new word, with a hash of $digits digits → composed',
		({ digits }) => {
			const body = bodyHashed('c'.repeat(digits))

			expect(composedRunOf({ body })).toEqual({ ok: true, record: runRecordOf(body) })
		},
	)

	it('an input with a hash of 41 digits → one fault, at its field', () => {
		expect(composedRunOf({ body: bodyHashed('c'.repeat(41)) })).toEqual({
			ok: false,
			faults: [{ field: 'body.inputs[0].hash', why: 'does not match pattern' }],
		})
	})
})
