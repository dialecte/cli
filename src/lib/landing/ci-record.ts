/** The lot's CI record (`ci.jsonl` in its store folder): append-only, one line per read of the host's checks. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { appendLine } from '../events/write-event.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	CI_CHECK_OPTIONAL_KEYS,
	CI_CHECK_OUTCOMES,
	CI_CHECK_REQUIRED_KEYS,
	CI_RECORD_FILE,
	CI_RECORD_KEYS,
	CI_RECORD_LINE_LIMIT,
	CI_RECORD_NOT_WRITTEN,
	CI_RECORD_SCHEMA,
	CI_RECORD_SOURCES,
	CI_RECORD_STATES,
	CI_RECORD_STRING_KEYS,
} from './ci-record.constants.ts'

import type { ChangeRequestChecks, CheckRead, HostRefusal } from '../host/host.types.ts'
import type { CiEvidence, CiRecord, CiRecordSource } from './ci-record.types.ts'

/**
 * `record` appended as one line to the lot folder's `ci.jsonl`.
 *
 * @intent keep what the host's checks said when a verb read them
 * @internal
 */
export function appendCiRecord(params: { lotFolder: string; record: CiRecord }): void {
	appendLine({
		file: join(params.lotFolder, CI_RECORD_FILE),
		line: Buffer.from(`${JSON.stringify(params.record)}\n`, 'utf8'),
		limit: CI_RECORD_LINE_LIMIT,
	})
}

/**
 * A verb's read of change request `number`'s checks appended to the lot folder's `ci.jsonl` (its head the one the
 * checks ran on), whatever their state: the record is the history. A refused read writes nothing; a line that cannot
 * be appended answers the line saying so (the verb goes on, its read was only not kept).
 *
 * @intent keep each read of the checks as evidence, the same way for every verb that reads them
 * @internal
 */
export function recordChecksRead(params: {
	lotFolder: string
	by: CiRecordSource
	number: number
	checks: ChangeRequestChecks | HostRefusal
	now: Date
}): string | undefined {
	const { checks } = params
	if ('refusal' in checks) return undefined
	try {
		appendCiRecord({
			lotFolder: params.lotFolder,
			record: {
				schema: CI_RECORD_SCHEMA,
				at: params.now.toISOString(),
				by: params.by,
				number: params.number,
				head: checks.head,
				state: checks.state,
				checks: checks.checks,
			},
		})
		return undefined
	} catch (error) {
		return fillMessage({
			template: CI_RECORD_NOT_WRITTEN,
			values: { reason: (error as Error).message },
		})
	}
}

/**
 * The lines of the lot folder's `ci.jsonl`, oldest first; none without the file, a line that cannot be read or does
 * not match the record (`ciRecordOf`) left out: a damaged line is never evidence.
 *
 * @intent read the history of a lot's CI reads
 * @internal
 */
export function readCiRecords(params: { lotFolder: string }): CiRecord[] {
	const file = join(params.lotFolder, CI_RECORD_FILE)
	if (!existsSync(file)) return []
	return readFileSync(file, 'utf8').split('\n').flatMap(ciRecordOf)
}

/**
 * The newest line of change request `number` at `head`, green only when its state is green; undefined when no line
 * names that head (a later commit is a new head with no line).
 *
 * @intent tell whether a head's checks were read, and green
 * @internal
 */
export function ciEvidenceOf(params: {
	lotFolder: string
	number: number
	head: string
}): CiEvidence | undefined {
	const newest = readCiRecords({ lotFolder: params.lotFolder })
		.filter((record) => record.number === params.number && record.head === params.head)
		.at(-1)
	return newest === undefined ? undefined : { ...newest, green: newest.state === 'green' }
}

/**
 * A line of `ci.jsonl` as a record: none when it is no JSON object of the record's schema, keys and values (a known
 * verb, state and outcome, each check an object of its own keys), or a failing line that names no failing check.
 */
function ciRecordOf(line: string): CiRecord[] {
	if (line.trim() === '') return []
	let parsed: unknown
	try {
		parsed = JSON.parse(line)
	} catch {
		return []
	}
	const record = plainObjectOf(parsed)
	if (record === undefined || !isCiRecord(record)) return []
	return [record]
}

/** Whether `record` holds exactly the record's keys, each of its value. */
function isCiRecord(record: Record<string, unknown>): record is CiRecord {
	const { checks } = record
	return (
		hasOnlyKeys({ record, keys: CI_RECORD_KEYS }) &&
		CI_RECORD_KEYS.every((key) => key in record) &&
		record.schema === CI_RECORD_SCHEMA &&
		CI_RECORD_STRING_KEYS.every((key) => typeof record[key] === 'string') &&
		CI_RECORD_SOURCES.some((source) => source === record.by) &&
		CI_RECORD_STATES.some((state) => state === record.state) &&
		Number.isInteger(record.number) &&
		Array.isArray(checks) &&
		checks.every(isCheckRead) &&
		(record.state !== 'failing' || checks.some((check) => check.outcome === 'failing'))
	)
}

/** Whether `value` is a check of a line: an object of its keys, strings, a known outcome. */
function isCheckRead(value: unknown): value is CheckRead {
	const check = plainObjectOf(value)
	return (
		check !== undefined &&
		hasOnlyKeys({ record: check, keys: [...CI_CHECK_REQUIRED_KEYS, ...CI_CHECK_OPTIONAL_KEYS] }) &&
		CI_CHECK_REQUIRED_KEYS.every((key) => typeof check[key] === 'string') &&
		CI_CHECK_OPTIONAL_KEYS.every((key) => !(key in check) || typeof check[key] === 'string') &&
		CI_CHECK_OUTCOMES.some((outcome) => outcome === check.outcome)
	)
}

/** Whether every key of `record` is one of `keys`. */
function hasOnlyKeys(params: {
	record: Record<string, unknown>
	keys: readonly string[]
}): boolean {
	return Object.keys(params.record).every((key) => params.keys.includes(key))
}

/** A value as a plain object, or undefined. */
function plainObjectOf(value: unknown): Record<string, unknown> | undefined {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined
}
