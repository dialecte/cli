/**
 * The lot's CI record (design 2.2): `ci.jsonl` is append-only, one line per read of the host's checks; the evidence of
 * a head is the newest line of its change request and head, green only when that line's state is green; a later
 * commit is a new head with no line, so an older head's green never counts for it.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { CI_RECORD_FILE } from './ci-record.constants.ts'
import { appendCiRecord, ciEvidenceOf, readCiRecords } from './ci-record.ts'

import { describe, expect, it } from 'vitest'

import type { CiRecord } from './ci-record.types.ts'

const HEAD = 'a'.repeat(40)
const NEWER_HEAD = 'b'.repeat(40)
const DEFAULT_AT = '2026-11-27T10:00:00.000Z'

/** A line of the record for change request 7 at `HEAD`, as `lot review` writes it unless said. */
function recordOf(overrides: Partial<CiRecord> = {}): CiRecord {
	return {
		schema: 1,
		at: DEFAULT_AT,
		by: 'review',
		number: 7,
		head: HEAD,
		state: 'green',
		checks: [{ name: 'ci-ok', outcome: 'passed', run: '111', url: 'https://host.test/runs/111' }],
		...overrides,
	}
}

/** The lines of the folder's `ci.jsonl`; none without the file. */
function linesOf(lotFolder: string): string[] {
	const file = join(lotFolder, CI_RECORD_FILE)
	return existsSync(file)
		? readFileSync(file, 'utf8')
				.split('\n')
				.filter((line) => line !== '')
		: []
}

describe('appendCiRecord and readCiRecords', () => {
	it('a record appended → one JSON line of ci.jsonl holding it as given, a second record a second line, the first untouched', () => {
		const lotFolder = temporaryFolder('dialecte-ci-record-')
		const first = recordOf()
		const second = recordOf({
			by: 'approve',
			at: '2026-11-27T11:00:00.000Z',
			state: 'pending',
			checks: [{ name: 'ci-ok', outcome: 'pending' }],
		})

		expect(appendCiRecord({ lotFolder, record: first })).toBeUndefined()
		const afterFirst = linesOf(lotFolder)
		expect(appendCiRecord({ lotFolder, record: second })).toBeUndefined()

		expect(afterFirst.map((line) => JSON.parse(line) as unknown)).toEqual([first])
		expect(linesOf(lotFolder).map((line) => JSON.parse(line) as unknown)).toEqual([first, second])
		expect(linesOf(lotFolder)[0]).toBe(afterFirst[0])
		expect(readCiRecords({ lotFolder })).toEqual([first, second])
	})

	it('no ci.jsonl → no record; a line that is no record is left out, the others read in order', () => {
		const empty = temporaryFolder('dialecte-ci-record-')
		const damaged = temporaryFolder('dialecte-ci-record-')
		const record = recordOf()
		writeFileSync(
			join(damaged, CI_RECORD_FILE),
			`${JSON.stringify(record)}\nnot json\n${JSON.stringify(recordOf({ head: NEWER_HEAD }))}\n`,
		)

		expect(readCiRecords({ lotFolder: empty })).toEqual([])
		expect(readCiRecords({ lotFolder: damaged })).toEqual([record, recordOf({ head: NEWER_HEAD })])
	})
})

describe('ciEvidenceOf', () => {
	const PENDING = recordOf({
		at: '2026-11-27T10:00:00.000Z',
		state: 'pending',
		checks: [{ name: 'ci-ok', outcome: 'pending' }],
	})
	const FAILING = recordOf({
		at: '2026-11-27T10:30:00.000Z',
		state: 'failing',
		checks: [{ name: 'shard 2', outcome: 'failing', run: '112' }],
	})
	const GREEN = recordOf({ at: '2026-11-27T11:00:00.000Z' })

	it.each<{
		name: string
		records: CiRecord[]
		number: number
		head: string
		expected: { green: boolean; state: CiRecord['state']; at: string }
	}>([
		{
			name: 'a pending read then a green one on the head → the newest line, green',
			records: [PENDING, GREEN],
			number: 7,
			head: HEAD,
			expected: { green: true, state: 'green', at: GREEN.at },
		},
		{
			name: 'a green read then a failing one on the head → the newest line, not green',
			records: [GREEN, FAILING],
			number: 7,
			head: HEAD,
			expected: { green: false, state: 'failing', at: FAILING.at },
		},
		{
			name: 'a green read then a pending one on the head → the newest line, not green',
			records: [GREEN, { ...PENDING, at: '2026-11-27T12:00:00.000Z' }],
			number: 7,
			head: HEAD,
			expected: { green: false, state: 'pending', at: '2026-11-27T12:00:00.000Z' },
		},
		{
			name: 'a read that found no check → not green',
			records: [recordOf({ state: 'none', checks: [] })],
			number: 7,
			head: HEAD,
			expected: { green: false, state: 'none', at: DEFAULT_AT },
		},
		{
			name: 'a green read of the older head, a pending one of the new head → the new head’s line only',
			records: [GREEN, recordOf({ head: NEWER_HEAD, state: 'pending', checks: [] })],
			number: 7,
			head: NEWER_HEAD,
			expected: { green: false, state: 'pending', at: DEFAULT_AT },
		},
	])('$name', ({ records, number, head, expected }) => {
		const lotFolder = temporaryFolder('dialecte-ci-evidence-')
		for (const record of records)
			appendFileSync(join(lotFolder, CI_RECORD_FILE), `${JSON.stringify(record)}\n`)

		expect(ciEvidenceOf({ lotFolder, number, head })).toEqual(expect.objectContaining(expected))
	})

	it.each<{ name: string; records: CiRecord[]; number: number; head: string }>([
		{
			name: 'a green read of an older head → no evidence for the new head',
			records: [GREEN],
			number: 7,
			head: NEWER_HEAD,
		},
		{
			name: 'a green read of another change request → no evidence',
			records: [GREEN],
			number: 8,
			head: HEAD,
		},
		{
			name: 'no record at all → no evidence',
			records: [],
			number: 7,
			head: HEAD,
		},
	])('$name', ({ records, number, head }) => {
		const lotFolder = temporaryFolder('dialecte-ci-evidence-')
		for (const record of records)
			appendFileSync(join(lotFolder, CI_RECORD_FILE), `${JSON.stringify(record)}\n`)

		expect(ciEvidenceOf({ lotFolder, number, head })).toBeUndefined()
	})

	it('the evidence of a head carries the checks of its line, with their run and page', () => {
		const lotFolder = temporaryFolder('dialecte-ci-evidence-')
		appendFileSync(join(lotFolder, CI_RECORD_FILE), `${JSON.stringify(FAILING)}\n`)

		expect(ciEvidenceOf({ lotFolder, number: 7, head: HEAD })?.checks).toEqual(FAILING.checks)
	})
})

/** Lines whose `checks` the reader leaves out. */
const MALFORMED_CHECKS: { title: string; line: Record<string, unknown> }[] = [
	{ title: 'a null item', line: { ...recordOf(), checks: [null] } },
	{ title: 'a string item', line: { ...recordOf(), checks: ['ci-ok'] } },
	{
		title: 'a failing line with a null item',
		line: { ...recordOf(), state: 'failing', checks: [null] },
	},
	{
		title: 'an item with a key the schema does not name',
		line: { ...recordOf(), checks: [{ name: 'ci-ok', outcome: 'passed', extra: 1 }] },
	},
	{ title: 'an item with no name', line: { ...recordOf(), checks: [{ outcome: 'passed' }] } },
	{
		title: 'an item with a number name',
		line: { ...recordOf(), checks: [{ name: 7, outcome: 'passed' }] },
	},
	{
		title: 'an item of another outcome',
		line: { ...recordOf(), checks: [{ name: 'ci-ok', outcome: 'skipped' }] },
	},
	{
		title: 'a failing line whose checks name no failing check',
		line: { ...recordOf(), state: 'failing', checks: [{ name: 'ci-ok', outcome: 'passed' }] },
	},
	{
		title: 'a failing line with no check at all',
		line: { ...recordOf(), state: 'failing', checks: [] },
	},
]

/** The rows above that only the reader refuses; the schema accepts them. */
const READER_ONLY_TITLES = [
	'a failing line whose checks name no failing check',
	'a failing line with no check at all',
]
const READER_ONLY_ROWS = MALFORMED_CHECKS.filter((row) => READER_ONLY_TITLES.includes(row.title))

describe('a malformed line is not evidence', () => {
	const NEWER = { ...recordOf(), at: '2026-11-27T12:00:00.000Z' }

	it.each(MALFORMED_CHECKS)(
		'$title -> left out of the read, the older well-formed line is the evidence',
		({ line }) => {
			const lotFolder = temporaryFolder('dialecte-ci-malformed-')
			const good = recordOf()
			appendFileSync(
				join(lotFolder, CI_RECORD_FILE),
				`${JSON.stringify(good)}\n${JSON.stringify({ ...line, at: NEWER.at })}\n`,
			)

			expect({
				read: readCiRecords({ lotFolder }),
				evidence: ciEvidenceOf({ lotFolder, number: 7, head: HEAD })?.at,
			}).toEqual({ read: [good], evidence: good.at })
		},
	)

	it.each(MALFORMED_CHECKS)('$title alone -> no evidence for its head', ({ line }) => {
		const lotFolder = temporaryFolder('dialecte-ci-malformed-')
		appendFileSync(join(lotFolder, CI_RECORD_FILE), `${JSON.stringify(line)}\n`)

		expect(ciEvidenceOf({ lotFolder, number: 7, head: HEAD })).toBeUndefined()
	})
})

describe('ci-record.schema.json and the reader agree on every line', () => {
	type CheckSchema = {
		type?: string
		required?: string[]
		additionalProperties?: boolean
		properties?: Record<string, { type?: string; enum?: unknown[] }>
	}
	type LineSchema = {
		type?: string
		required?: string[]
		additionalProperties?: boolean
		properties?: Record<
			string,
			{ type?: string; const?: unknown; enum?: unknown[]; items?: CheckSchema }
		>
	}

	const LINE_KEYS = ['schema', 'at', 'by', 'number', 'head', 'state', 'checks']
	const LINE_TYPES: Record<string, string> = {
		at: 'string',
		by: 'string',
		number: 'integer',
		head: 'string',
		state: 'string',
		checks: 'array',
	}

	/** What `input` breaks of ci-record.schema.json; throws when the file does not read. */
	function schemaViolationsOf(input: Record<string, unknown>): string[] {
		const line = JSON.parse(JSON.stringify(input)) as Record<string, unknown>
		const schema = JSON.parse(
			readFileSync(join(import.meta.dirname, 'ci-record.schema.json'), 'utf8'),
		) as LineSchema
		const properties = schema.properties ?? {}
		const keys = Object.keys(line)
		const item = properties.checks?.items
		const named = item?.properties ?? {}
		return [
			...(schema.type === 'object' ? [] : ['not an object schema']),
			...(schema.additionalProperties === false ? [] : ['additional properties allowed']),
			...LINE_KEYS.filter((key) => !(schema.required ?? []).includes(key)).map(
				(key) => `schema does not require ${key}`,
			),
			...Object.entries(LINE_TYPES)
				.filter(([key, type]) => properties[key]?.type !== type)
				.map(([key]) => `schema does not type ${key}`),
			...(item?.type === 'object' ? [] : ['items not typed object']),
			...(item?.additionalProperties === false ? [] : ['check additional properties allowed']),
			...['name', 'outcome']
				.filter((key) => !(item?.required ?? []).includes(key))
				.map((key) => `schema does not require check ${key}`),
			...['name', 'outcome']
				.filter((key) => named[key]?.type !== 'string')
				.map((key) => `schema does not type check ${key}`),
			...(schema.required ?? [])
				.filter((key) => !keys.includes(key))
				.map((key) => `missing ${key}`),
			...keys.filter((key) => !(key in properties)).map((key) => `unnamed ${key}`),
			...keys.flatMap(function valueViolations(key): string[] {
				const property = properties[key]
				const value = line[key]
				if (property === undefined || key === 'checks') return []
				if (property.type === 'integer' && !Number.isInteger(value)) return [`${key} type`]
				if (property.type === 'string' && typeof value !== 'string') return [`${key} type`]
				if ('const' in property && value !== property.const) return [`${key} const`]
				if (property.enum !== undefined && !property.enum.includes(value)) return [`${key} enum`]
				return []
			}),
			...(Array.isArray(line.checks)
				? (line.checks as unknown[]).flatMap(function checkViolations(check) {
						if (typeof check !== 'object' || check === null) return ['check type']
						const fields = check as Record<string, unknown>
						return [
							...(item?.required ?? [])
								.filter((key) => !(key in fields))
								.map((key) => `check missing ${key}`),
							...Object.keys(fields)
								.filter((key) => !(key in named))
								.map((key) => `check unnamed ${key}`),
							...Object.entries(named).flatMap(([key, property]) =>
								key in fields && property.type === 'string' && typeof fields[key] !== 'string'
									? [`check ${key} type`]
									: [],
							),
							...(named.outcome?.enum?.includes(fields.outcome) === false
								? ['check outcome enum']
								: []),
						]
					})
				: ['checks type']),
		]
	}

	/** Whether the schema accepts the line; what its read threw when the file does not read. */
	function schemaVerdictOf(line: Record<string, unknown>): boolean | string {
		try {
			return schemaViolationsOf(line).length === 0
		} catch (error) {
			return String(error)
		}
	}

	/** Whether the reader keeps the line; what it threw when it throws. */
	function readerVerdictOf(line: Record<string, unknown>): boolean | string {
		const lotFolder = temporaryFolder('dialecte-ci-schema-')
		writeFileSync(join(lotFolder, CI_RECORD_FILE), `${JSON.stringify(line)}\n`)
		try {
			return readCiRecords({ lotFolder }).length === 1
		} catch (error) {
			return String(error)
		}
	}

	/** The line without `key`. */
	function without(key: string): Record<string, unknown> {
		const { [key]: _dropped, ...rest } = recordOf() as unknown as Record<string, unknown>
		return rest
	}

	const PARITY_ROWS: { title: string; line: Record<string, unknown>; accepted: boolean }[] = [
		{ title: 'a review line', line: recordOf(), accepted: true },
		{
			title: 'an approve line of a pending read',
			line: recordOf({
				by: 'approve',
				state: 'pending',
				checks: [{ name: 'ci-ok', outcome: 'pending' }],
			}),
			accepted: true,
		},
		{
			title: 'a line of a read that found no check',
			line: recordOf({ state: 'none', checks: [] }),
			accepted: true,
		},
		{ title: 'a line of another schema', line: { ...recordOf(), schema: 2 }, accepted: false },
		{
			title: 'a line of a fractional number',
			line: { ...recordOf(), number: 7.5 },
			accepted: false,
		},
		{
			title: 'a line with a key the schema does not name',
			line: { ...recordOf(), until: 'x' },
			accepted: false,
		},
		{ title: 'a line of another verb', line: { ...recordOf(), by: 'merge' }, accepted: false },
		{ title: 'a line without its head', line: without('head'), accepted: false },
		{ title: 'a line without its at', line: without('at'), accepted: false },
		{ title: 'a line without its by', line: without('by'), accepted: false },
		{ title: 'a state outside the enum', line: { ...recordOf(), state: 'red' }, accepted: false },
		{ title: 'a number given as a string', line: { ...recordOf(), number: '7' }, accepted: false },
		{ title: 'a checks that is no array', line: { ...recordOf(), checks: {} }, accepted: false },
		{
			title: 'a line with a bad outcome',
			line: { ...recordOf(), checks: [{ name: 'ci-ok', outcome: 'skipped' }] },
			accepted: false,
		},
		...MALFORMED_CHECKS.filter((row) => !READER_ONLY_TITLES.includes(row.title)).map((row) => ({
			title: row.title,
			line: row.line,
			accepted: false,
		})),
	]

	it.each(PARITY_ROWS)('$title', ({ line, accepted }) => {
		expect({
			schema: schemaVerdictOf(line),
			reader: readerVerdictOf(line),
		}).toEqual({ schema: accepted, reader: accepted })
	})

	/**
	 * A failing line that names no failing check: a JSON schema expresses "at least one item of outcome failing when
	 * the state is failing" poorly, so the schema accepts it and the reader, the authority, refuses it.
	 */
	it.each(READER_ONLY_ROWS)(
		'$title -> the schema accepts it, the reader leaves it out',
		({ line }) => {
			expect({ schema: schemaVerdictOf(line), reader: readerVerdictOf(line) }).toEqual({
				schema: true,
				reader: false,
			})
		},
	)
})
