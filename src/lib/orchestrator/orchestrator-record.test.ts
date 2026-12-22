/**
 * The record reader over whole orchestrator documents: the typed value of a valid `state.json` or log line, and for
 * a broken one the code, field and message of its first fault. The moved cases of the hand parser's table, the event
 * rows, and the lot states against their list.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { LOT_STATE_NAMES } from '../store/store.constants.ts'
import { readOrchestratorRecord } from './orchestrator-record.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema } from '../../factory/json-schema/json-schema.types.ts'

type FaultView = { code: unknown; field?: unknown; message: string }
type ThrownView = FaultView & { isError: boolean; name: string }
type RecordKind = 'state' | 'event'
type ReadRow = { text: string }
type FaultRow = { value: unknown; expected: FaultView }

const STATE_LABEL = 'orchestrator-state.schema.json'
const EVENT_LABEL = 'orchestrator-event.schema.json'
const STATE_SCHEMA = schemaFile(STATE_LABEL)
const EVENT_SCHEMA = schemaFile(EVENT_LABEL)
const FIXTURES = join(import.meta.dirname, 'fixtures')

function schemaFile(label: string): JsonSchema {
	return JSON.parse(readFileSync(join(import.meta.dirname, label), 'utf8')) as JsonSchema
}

/** What the reader answers for `text` read as a `kind` document: the value, or its fault described. */
function readOf(params: { text: string; kind: RecordKind }): { value: unknown } | ThrownView {
	const isState = params.kind === 'state'
	try {
		return {
			value: readOrchestratorRecord({
				text: params.text,
				schema: isState ? STATE_SCHEMA : EVENT_SCHEMA,
				schemas: { [STATE_LABEL]: STATE_SCHEMA, [EVENT_LABEL]: EVENT_SCHEMA },
				root: params.kind,
			}),
		}
	} catch (error) {
		const fault = error as { code?: unknown; field?: unknown }
		return {
			isError: error instanceof Error,
			name: error instanceof Error ? error.name : typeof error,
			code: fault.code,
			...(fault.field === undefined ? {} : { field: fault.field }),
			message: error instanceof Error ? error.message : String(error),
		}
	}
}

/** The answer a fault row expects: a fault is an Error named OrchestratorFault. */
function faultAnswer(expected: FaultView): ThrownView {
	return { isError: true, name: 'OrchestratorFault', ...expected }
}

/** `record` without the keys given: a missing field is a key that is not there. */
function omit(params: { record: Record<string, unknown>; key: string }): Record<string, unknown> {
	return Object.fromEntries(Object.entries(params.record).filter(([key]) => key !== params.key))
}

/** What the reader answers for a valid `text`: the value and its serialization, so the key order is judged too. */
function orderedReadOf(params: { text: string; kind: RecordKind }): unknown {
	const answer = readOf(params)
	return 'value' in answer
		? { value: answer.value, serialized: JSON.stringify(answer.value) }
		: answer
}

/** The answer a valid `text` must give: the parsed document, in the order it was written. */
function writtenOrder(text: string): unknown {
	const value: unknown = JSON.parse(text)
	return { value, serialized: JSON.stringify(value) }
}

function textOf(value: unknown): string {
	return typeof value === 'string' ? value : JSON.stringify(value)
}

const OUT_OF_ORDER_STATE = `{
	"seen": [],
	"workspace": { "key": "workspace-123456789abc", "root": "/workspace" },
	"schema": 1,
	"lanes": [
		{
			"queue": [],
			"name": "cli",
			"mode": "running",
			"plan": "./plan.md",
			"owns": [],
			"holds": [],
			"repos": ["cli"]
		}
	],
	"updatedAt": "2026-11-26T09:00:00.000Z",
	"lots": [],
	"runs": [],
	"runners": [],
	"held": [],
	"waitingOnYou": [],
	"prs": [],
	"next": []
}`

const STATE_TEXTS: Record<string, ReadRow> = {
	'complete valid orchestrator state document -> the state as written': {
		text: `{
	"schema": 1,
	"workspace": {
		"root": "/workspace",
		"key": "workspace-123456789abc"
	},
	"updatedAt": "2026-11-26T09:00:00.000Z",
	"lanes": [
		{
			"name": "cli",
			"repos": ["cli"],
			"holds": ["lane-a"],
			"owns": ["release"],
			"mode": "running",
			"plan": "../plan.md",
			"queue": ["lane-a"],
			"pin": "runner-a"
		}
	],
	"lots": [
		{
			"id": "lane-a",
			"lane": "cli",
			"repo": "cli",
			"state": "working",
			"station": "implement",
			"attempt": 1,
			"pr": "108",
			"head": "84e4b502",
			"run": {
				"runner": "runner-a",
				"handle": "run-a"
			}
		}
	],
	"runs": [
		{
			"id": "run-a",
			"kind": "station",
			"subject": "lane-a",
			"runner": "runner-a",
			"attempt": 1,
			"status": "running",
			"started": "2026-11-26T08:59:00.000Z",
			"until": "2026-11-26T10:00:00.000Z"
		}
	],
	"runners": [
		{
			"id": "runner-a",
			"available": true,
			"until": "2026-11-26T10:00:00.000Z",
			"tokensSinceReset": 1200,
			"usage": "normal"
		}
	],
	"held": [
		{
			"item": "lane-b",
			"by": "overlap",
			"since": "2026-11-26T08:30:00.000Z",
			"until": "2026-11-26T11:00:00.000Z"
		}
	],
	"waitingOnYou": [
		{
			"id": "gate-a",
			"kind": "gate",
			"text": "Approve the implementation.",
			"line": "dialecte lot approve lane-a",
			"options": ["approve", "refuse"]
		}
	],
	"prs": [
		{
			"repo": "cli",
			"head": "84e4b502",
			"ci": "passing",
			"review": "review.json"
		}
	],
	"next": [
		{
			"lane": "cli",
			"lot": "lane-b"
		}
	],
	"seen": [
		{
			"source": "lane",
			"event": "event-a"
		}
	]
}`,
	},
	'valid state document with its keys out of schema order, at the root and nested -> the state in the written order':
		{
			text: OUT_OF_ORDER_STATE,
		},
	'valid orchestrator state document without optional fields -> the state as written': {
		text: `{
	"schema": 1,
	"workspace": {
		"root": "/workspace",
		"key": "workspace-123456789abc"
	},
	"updatedAt": "2026-11-26T09:00:00.000Z",
	"lanes": [
		{
			"name": "cli",
			"repos": ["cli"],
			"holds": ["lane-a"],
			"owns": ["release"],
			"mode": "running",
			"plan": "../plan.md",
			"queue": ["lane-a"]
		}
	],
	"lots": [
		{
			"id": "lane-a",
			"lane": "cli",
			"repo": "cli",
			"state": "working",
			"station": "implement",
			"attempt": 1,
			"pr": "108",
			"head": "84e4b502"
		}
	],
	"runs": [
		{
			"id": "run-a",
			"kind": "station",
			"subject": "lane-a",
			"runner": "runner-a",
			"attempt": 1,
			"status": "running",
			"started": "2026-11-26T08:59:00.000Z"
		}
	],
	"runners": [
		{
			"id": "runner-a",
			"available": true,
			"tokensSinceReset": 1200
		}
	],
	"held": [
		{
			"item": "lane-b",
			"by": "overlap",
			"since": "2026-11-26T08:30:00.000Z"
		}
	],
	"waitingOnYou": [
		{
			"id": "gate-a",
			"kind": "gate",
			"text": "Approve the implementation."
		}
	],
	"prs": [
		{
			"repo": "cli",
			"head": "84e4b502",
			"ci": "passing",
			"review": "review.json"
		}
	],
	"next": [
		{
			"lane": "cli",
			"lot": "lane-b"
		}
	],
	"seen": [
		{
			"source": "lane",
			"event": "event-a"
		}
	]
}`,
	},
}

const FIXTURE_FILES = readdirSync(FIXTURES).filter(function isJson(file) {
	return file.endsWith('.json')
})

describe('readOrchestratorRecord, valid state documents (matrix 21)', () => {
	it.each(Object.entries(STATE_TEXTS))('%s', (_title, row) => {
		expect(orderedReadOf({ text: row.text, kind: 'state' })).toEqual(writtenOrder(row.text))
	})

	it.each(FIXTURE_FILES)('fixtures/%s -> the state as written', (file) => {
		const text = readFileSync(join(FIXTURES, file), 'utf8')

		expect(orderedReadOf({ text, kind: 'state' })).toEqual(writtenOrder(text))
	})
})

const EMPTY_STATE = {
	schema: 1,
	workspace: { root: '/workspace', key: 'workspace-123456789abc' },
	updatedAt: '2026-11-26T09:00:00.000Z',
	lanes: [],
	lots: [],
	runs: [],
	runners: [],
	held: [],
	waitingOnYou: [],
	prs: [],
	next: [],
	seen: [],
}

const LANE = {
	name: 'cli',
	repos: ['cli'],
	holds: [],
	owns: [],
	mode: 'running',
	plan: './plan.md',
	queue: [],
}

const LOT = {
	id: 'lot-a',
	lane: 'cli',
	repo: 'cli',
	state: 'working',
	station: 'test',
	attempt: 1,
	pr: '',
	head: 'head-a',
}

const RUN = {
	id: 'run-a',
	kind: 'station',
	subject: 'lot-a',
	runner: 'runner-a',
	attempt: 1,
	status: 'running',
	started: '2026-11-26T08:59:00.000Z',
}

const RUNNER = { id: 'runner-a', available: true, tokensSinceReset: 1200 }

const HELD = { item: 'cli', by: 'user', since: '2026-11-26T08:00:00.000Z' }

const WAITING = { id: 'gate-a', kind: 'gate', text: 'Approve the lot.' }

/** `EMPTY_STATE` without `field`. */
function stateWithout(field: string): Record<string, unknown> {
	return Object.fromEntries(Object.entries(EMPTY_STATE).filter(([key]) => key !== field))
}

const STATE_FAULTS: Record<string, FaultRow> = {
	'not JSON -> not-json fault, no field, exact message': {
		value: '{"schema":1,',
		expected: { code: 'not-json', message: 'invalid JSON' },
	},
	'root a list -> invalid-value on the root label': {
		value: [],
		expected: { code: 'invalid-value', field: 'state', message: 'state: expected object' },
	},
	'root null -> invalid-value on the root label': {
		value: null,
		expected: { code: 'invalid-value', field: 'state', message: 'state: expected object' },
	},
	'root a string -> invalid-value on the root label': {
		value: '"x"',
		expected: { code: 'invalid-value', field: 'state', message: 'state: expected object' },
	},
	'root a number -> invalid-value on the root label': {
		value: 1,
		expected: { code: 'invalid-value', field: 'state', message: 'state: expected object' },
	},
	'unknown schema 2 -> unknown-schema fault on schema, exact message': {
		value: { ...EMPTY_STATE, schema: 2 },
		expected: { code: 'unknown-schema', field: 'schema', message: 'schema: unknown version 2' },
	},
	'schema the string "1" -> unknown-schema fault': {
		value: { ...EMPTY_STATE, schema: '1' },
		expected: { code: 'unknown-schema', field: 'schema', message: 'schema: unknown version 1' },
	},
	'schema null -> unknown-schema fault': {
		value: { ...EMPTY_STATE, schema: null },
		expected: { code: 'unknown-schema', field: 'schema', message: 'schema: unknown version null' },
	},
	'schema a list -> unknown-schema fault': {
		value: { ...EMPTY_STATE, schema: [1] },
		expected: { code: 'unknown-schema', field: 'schema', message: 'schema: unknown version 1' },
	},
	'schema 2 and a missing workspace -> the unknown schema wins': {
		value: { ...stateWithout('workspace'), schema: 2 },
		expected: { code: 'unknown-schema', field: 'schema', message: 'schema: unknown version 2' },
	},
	'whole document missing root schema -> missing-field fault on schema, the first required field': {
		value: stateWithout('schema'),
		expected: { code: 'missing-field', field: 'schema', message: 'schema: expected 1' },
	},
	'unknown root field -> unknown-field fault on the first unknown key in code-unit order': {
		value: { ...EMPTY_STATE, zzz: true, aaa: false },
		expected: { code: 'unknown-field', field: 'aaa', message: 'state: unknown field "aaa"' },
	},
	'unknown root field and a later malformed known field -> the known field wins': {
		value: { ...EMPTY_STATE, aaa: true, updatedAt: 7 },
		expected: { code: 'invalid-value', field: 'updatedAt', message: 'updatedAt: expected string' },
	},
	'unknown root field and a missing known field -> the missing field wins': {
		value: { ...stateWithout('seen'), aaa: true },
		expected: { code: 'missing-field', field: 'seen', message: 'seen: expected array' },
	},
	'unknown nested field before a later malformed field -> unknown-field fault on the nested key': {
		value: { ...EMPTY_STATE, workspace: { ...EMPTY_STATE.workspace, aaa: true }, updatedAt: 7 },
		expected: {
			code: 'unknown-field',
			field: 'workspace.aaa',
			message: 'workspace: unknown field "aaa"',
		},
	},
	'unknown field in a list item -> unknown-field fault on the indexed key': {
		value: { ...EMPTY_STATE, lanes: [{ ...LANE, zzz: 1 }] },
		expected: {
			code: 'unknown-field',
			field: 'lanes[0].zzz',
			message: 'lanes[0]: unknown field "zzz"',
		},
	},
	'whole document with malformed workspace and missing later updatedAt -> nested field wins': {
		value: omit({
			record: { ...EMPTY_STATE, workspace: { key: EMPTY_STATE.workspace.key } },
			key: 'updatedAt',
		}),
		expected: {
			code: 'missing-field',
			field: 'workspace.root',
			message: 'workspace.root: expected string',
		},
	},
	'whole document missing workspace key -> missing-field fault on workspace.key': {
		value: { ...EMPTY_STATE, workspace: { root: EMPTY_STATE.workspace.root } },
		expected: {
			code: 'missing-field',
			field: 'workspace.key',
			message: 'workspace.key: expected string',
		},
	},
	'whole document missing workspace -> missing-field fault, the $ref def says object': {
		value: stateWithout('workspace'),
		expected: { code: 'missing-field', field: 'workspace', message: 'workspace: expected object' },
	},
	'whole document missing updatedAt -> missing-field fault on updatedAt, the next root required field':
		{
			value: omit({ record: EMPTY_STATE, key: 'updatedAt' }),
			expected: {
				code: 'missing-field',
				field: 'updatedAt',
				message: 'updatedAt: expected string',
			},
		},
	'whole document missing lanes -> missing-field fault, expected array': {
		value: stateWithout('lanes'),
		expected: { code: 'missing-field', field: 'lanes', message: 'lanes: expected array' },
	},
	'lanes an object -> invalid-value fault, expected array': {
		value: { ...EMPTY_STATE, lanes: {} },
		expected: { code: 'invalid-value', field: 'lanes', message: 'lanes: expected array' },
	},
	'updatedAt of the wrong type -> invalid-value fault on updatedAt': {
		value: { ...EMPTY_STATE, updatedAt: 7 },
		expected: { code: 'invalid-value', field: 'updatedAt', message: 'updatedAt: expected string' },
	},
	'a lane missing its name -> missing-field fault on the indexed field': {
		value: { ...EMPTY_STATE, lanes: [omit({ record: LANE, key: 'name' })] },
		expected: {
			code: 'missing-field',
			field: 'lanes[0].name',
			message: 'lanes[0].name: expected string',
		},
	},
	'a lane list entry not a string -> invalid-value fault on the indexed item': {
		value: { ...EMPTY_STATE, lanes: [{ ...LANE, repos: ['cli', 3] }] },
		expected: {
			code: 'invalid-value',
			field: 'lanes[0].repos[1]',
			message: 'lanes[0].repos[1]: expected string',
		},
	},
	'lane mode outside running, hold, paused -> invalid-value fault on the lane mode': {
		value: { ...EMPTY_STATE, lanes: [{ ...LANE, mode: 'stopped' }] },
		expected: {
			code: 'invalid-value',
			field: 'lanes[0].mode',
			message: 'lanes[0].mode: expected running, hold, or paused',
		},
	},
	'lane mode 5 -> the enum wins over the type: expected running, hold, or paused': {
		value: { ...EMPTY_STATE, lanes: [{ ...LANE, mode: 5 }] },
		expected: {
			code: 'invalid-value',
			field: 'lanes[0].mode',
			message: 'lanes[0].mode: expected running, hold, or paused',
		},
	},
	'lane mode missing -> missing-field fault, the enum text': {
		value: { ...EMPTY_STATE, lanes: [omit({ record: LANE, key: 'mode' })] },
		expected: {
			code: 'missing-field',
			field: 'lanes[0].mode',
			message: 'lanes[0].mode: expected running, hold, or paused',
		},
	},
	'lot state outside the lot states (damaged) -> invalid-value fault with the derived enum text': {
		value: { ...EMPTY_STATE, lots: [{ ...LOT, state: 'damaged' }] },
		expected: {
			code: 'invalid-value',
			field: 'lots[0].state',
			message:
				'lots[0].state: expected working, ready, failed, canceled, input-required, or committed',
		},
	},
	'lot attempt a string -> invalid-value fault, expected number': {
		value: { ...EMPTY_STATE, lots: [{ ...LOT, attempt: 'one' }] },
		expected: {
			code: 'invalid-value',
			field: 'lots[0].attempt',
			message: 'lots[0].attempt: expected number',
		},
	},
	'lot run a number -> invalid-value fault, the $ref def says object': {
		value: { ...EMPTY_STATE, lots: [{ ...LOT, run: 5 }] },
		expected: {
			code: 'invalid-value',
			field: 'lots[0].run',
			message: 'lots[0].run: expected object',
		},
	},
	'lot run missing its runner -> missing-field fault on the nested field': {
		value: { ...EMPTY_STATE, lots: [{ ...LOT, run: { handle: 'run-a' } }] },
		expected: {
			code: 'missing-field',
			field: 'lots[0].run.runner',
			message: 'lots[0].run.runner: expected string',
		},
	},
	'a run missing its status -> missing-field fault on the indexed field': {
		value: { ...EMPTY_STATE, runs: [omit({ record: RUN, key: 'status' })] },
		expected: {
			code: 'missing-field',
			field: 'runs[0].status',
			message: 'runs[0].status: expected string',
		},
	},
	'a runner available a string -> invalid-value fault, expected boolean': {
		value: { ...EMPTY_STATE, runners: [{ ...RUNNER, available: 'yes' }] },
		expected: {
			code: 'invalid-value',
			field: 'runners[0].available',
			message: 'runners[0].available: expected boolean',
		},
	},
	'held by outside user, runner, overlap -> invalid-value fault on held by': {
		value: { ...EMPTY_STATE, held: [{ ...HELD, by: 'robot' }] },
		expected: {
			code: 'invalid-value',
			field: 'held[0].by',
			message: 'held[0].by: expected user, runner, or overlap',
		},
	},
	'waiting kind outside gate, question -> invalid-value fault on the waiting kind': {
		value: { ...EMPTY_STATE, waitingOnYou: [{ ...WAITING, kind: 'poll' }] },
		expected: {
			code: 'invalid-value',
			field: 'waitingOnYou[0].kind',
			message: 'waitingOnYou[0].kind: expected gate or question',
		},
	},
	'waiting options holding a number -> invalid-value fault on the indexed option': {
		value: { ...EMPTY_STATE, waitingOnYou: [{ ...WAITING, options: ['approve', 7] }] },
		expected: {
			code: 'invalid-value',
			field: 'waitingOnYou[0].options[1]',
			message: 'waitingOnYou[0].options[1]: expected string',
		},
	},
}

describe('readOrchestratorRecord, broken state documents (matrix 22-25)', () => {
	it.each(Object.entries(STATE_FAULTS))('%s', (_title, row) => {
		expect(readOf({ text: textOf(row.value), kind: 'state' })).toEqual(faultAnswer(row.expected))
	})
})

describe('readOrchestratorRecord, the lot states (matrix 30)', () => {
	it.each(LOT_STATE_NAMES)('a lot in the state %s -> read as written', (state) => {
		const document = { ...EMPTY_STATE, lots: [{ ...LOT, state }] }

		expect(orderedReadOf({ text: JSON.stringify(document), kind: 'state' })).toEqual(
			writtenOrder(JSON.stringify(document)),
		)
	})

	it('the lot-state enum of the state schema -> exactly LOT_STATE_NAMES in order, and the refusal lists them', () => {
		const lot = (STATE_SCHEMA.$defs as { lot: { properties: { state: { enum: unknown } } } }).lot
		const document = { ...EMPTY_STATE, lots: [{ ...LOT, state: 'damaged' }] }
		const names = [...LOT_STATE_NAMES]
		const listed = `${names.slice(0, -1).join(', ')}, or ${names.at(-1)}`

		expect({
			enum: lot.properties.state.enum,
			refusal: readOf({ text: JSON.stringify(document), kind: 'state' }),
		}).toEqual({
			enum: names,
			refusal: faultAnswer({
				code: 'invalid-value',
				field: 'lots[0].state',
				message: `lots[0].state: expected ${listed}`,
			}),
		})
	})
})

const EVENT = {
	schema: 1,
	id: 'event-a',
	at: '2026-11-26T09:00:00.000Z',
	kind: 'station',
	subject: 'lot-a',
	facts: { state: 'working' },
}

/** `EVENT` without `field`. */
function eventWithout(field: string): Record<string, unknown> {
	return Object.fromEntries(Object.entries(EVENT).filter(([key]) => key !== field))
}

const EVENT_VALID: Record<string, unknown> = {
	'whole event -> the event as written': EVENT,
	'event with empty facts -> the event as written': { ...EVENT, facts: {} },
	'event with nested facts -> facts kept whole': {
		...EVENT,
		facts: { lot: { id: 'lot-a', attempt: 2 }, notes: ['a', 'b'] },
	},
	'facts with any keys, even ones named like record fields -> open, kept whole': {
		...EVENT,
		facts: { schema: 2, id: 7, unexpected: { deep: [1, null, true] } },
	},
}

const EVENT_FAULTS: Record<string, FaultRow> = {
	'a line that is not JSON -> not-json, no field, exact message': {
		value: '{"schema":1,"id":"event-',
		expected: { code: 'not-json', message: 'invalid JSON' },
	},
	'root a list -> invalid-value on the root label': {
		value: [],
		expected: { code: 'invalid-value', field: 'event', message: 'event: expected object' },
	},
	'root null -> invalid-value on the root label': {
		value: null,
		expected: { code: 'invalid-value', field: 'event', message: 'event: expected object' },
	},
	'schema 2 -> unknown-schema on schema': {
		value: { ...EVENT, schema: 2 },
		expected: { code: 'unknown-schema', field: 'schema', message: 'schema: unknown version 2' },
	},
	'schema missing -> missing-field on schema': {
		value: eventWithout('schema'),
		expected: { code: 'missing-field', field: 'schema', message: 'schema: expected 1' },
	},
	'id missing -> missing-field on id': {
		value: eventWithout('id'),
		expected: { code: 'missing-field', field: 'id', message: 'id: expected string' },
	},
	'id a number -> invalid-value on id': {
		value: { ...EVENT, id: 7 },
		expected: { code: 'invalid-value', field: 'id', message: 'id: expected string' },
	},
	'at missing -> missing-field on at': {
		value: eventWithout('at'),
		expected: { code: 'missing-field', field: 'at', message: 'at: expected string' },
	},
	'kind missing -> missing-field on kind': {
		value: eventWithout('kind'),
		expected: { code: 'missing-field', field: 'kind', message: 'kind: expected string' },
	},
	'subject a boolean -> invalid-value on subject': {
		value: { ...EVENT, subject: true },
		expected: { code: 'invalid-value', field: 'subject', message: 'subject: expected string' },
	},
	'facts missing -> missing-field on facts': {
		value: eventWithout('facts'),
		expected: { code: 'missing-field', field: 'facts', message: 'facts: expected object' },
	},
	'facts a list -> invalid-value on facts': {
		value: { ...EVENT, facts: ['working'] },
		expected: { code: 'invalid-value', field: 'facts', message: 'facts: expected object' },
	},
	'unknown fields -> unknown-field on the first in code-unit order, the bare key': {
		value: { ...EVENT, zzz: 1, extra: true },
		expected: { code: 'unknown-field', field: 'extra', message: 'event: unknown field "extra"' },
	},
	'a missing field before an unknown one -> the missing field wins': {
		value: { ...eventWithout('id'), extra: true },
		expected: { code: 'missing-field', field: 'id', message: 'id: expected string' },
	},
}

describe('readOrchestratorRecord, log events (matrix 27)', () => {
	it.each(Object.entries(EVENT_VALID))('%s', (_title, value) => {
		expect(orderedReadOf({ text: JSON.stringify(value), kind: 'event' })).toEqual(
			writtenOrder(JSON.stringify(value)),
		)
	})

	it.each(Object.entries(EVENT_FAULTS))('%s', (_title, row) => {
		expect(readOf({ text: textOf(row.value), kind: 'event' })).toEqual(faultAnswer(row.expected))
	})
})

describe('readOrchestratorRecord, the item count text at a limit of 1', () => {
	const LIST_LABEL = 'list.schema.json'
	it.each<{ name: string; schema: JsonSchema; text: string; message: string }>([
		{
			name: 'minItems 1, an empty list',
			schema: { type: 'array', minItems: 1 },
			text: '[]',
			message: 'list: expected at least 1 item',
		},
		{
			name: 'maxItems 1, two items',
			schema: { type: 'array', maxItems: 1 },
			text: '[1,2]',
			message: 'list: expected at most 1 item',
		},
	])('$name -> the count text in the singular', ({ schema, text, message }) => {
		try {
			readOrchestratorRecord({ text, schema, schemas: { [LIST_LABEL]: schema }, root: 'list' })
			expect.unreachable('the reader accepted the list')
		} catch (error) {
			expect(error instanceof Error ? error.message : String(error)).toBe(message)
		}
	})
})
