/**
 * The two settings records of a lot, append-only: the repository half in the lot folder, the personal
 * half in the git common folder outside it. The one reader and writer of both.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { errorReasonOf } from '../error-reason.ts'
import { appendLine } from '../events/write-event.ts'
import { errorCodeOf } from '../file-system.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { isSignedText } from '../store/keep-decisions.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import {
	PERSONAL_RECORDS_FOLDER,
	SETTINGS_PIN_TEXTS,
	SETTINGS_RECORD_KEYS,
	SETTINGS_RECORD_LINE_LIMIT,
	SETTINGS_RECORD_OP_KEYS,
	SETTINGS_RECORD_OPS,
	SETTINGS_RECORD_SCHEMA,
} from './settings-pin.constants.ts'

import type {
	AppendSettingsRecordsParams,
	PersonalChangesRead,
	PersonalRecord,
	RepositoryRecord,
	SettingsRecordsRead,
} from './settings-pin.types.ts'

/**
 * Appends one line to the repository records of the lot folder and one to the personal records of the lot. A re-pin
 * writes the personal line first: the repository line is what puts it in force, so a failure before it never does.
 * A lot with no repository record that is left with a personal one is then refused until a re-pin.
 */
export function appendSettingsRecords(params: AppendSettingsRecordsParams): void {
	const [first, second] =
		params.entry.op === 'repin'
			? [appendPersonalRecord, appendRepositoryRecord]
			: [appendRepositoryRecord, appendPersonalRecord]
	first(params)
	second(params)
}

function appendRepositoryRecord(params: AppendSettingsRecordsParams): void {
	const { lotFolder, at, entry, pin } = params
	appendLine({
		file: repositoryFileOf({ lotFolder }),
		line: repositoryLineOf({ at, entry, pin }),
		limit: SETTINGS_RECORD_LINE_LIMIT,
	})
}

function appendPersonalRecord(params: AppendSettingsRecordsParams): void {
	const { lot, commonFolder, at, entry, pin } = params
	const head = { schema: SETTINGS_RECORD_SCHEMA, at }
	mkdirSync(join(commonFolder, PERSONAL_RECORDS_FOLDER), { recursive: true })
	// who signed a re-pin and why stay in the repository half
	const run = entry.op === 'run' ? { run: entry.run } : {}
	appendLine({
		file: personalRecordsFileOf({ commonFolder, lot }),
		line: lineOf({ ...head, op: entry.op, ...run, ...pin.personal }),
		limit: SETTINGS_RECORD_LINE_LIMIT,
	})
}

/** The line a record takes in the repository records, in UTF-8: what `SETTINGS_RECORD_LINE_LIMIT` counts. */
export function repositoryLineOf(
	params: Pick<AppendSettingsRecordsParams, 'at' | 'entry' | 'pin'>,
): Buffer {
	const { at, entry, pin } = params
	return lineOf({ schema: SETTINGS_RECORD_SCHEMA, at, ...entry, ...pin.repository })
}

/** The repository records of the lot folder as a station start and a re-pin judge them: refused too with no pin. */
export function readSettingsRecords(params: { lotFolder: string }): SettingsRecordsRead {
	const read = readRepositoryRecords(params)
	const file = repositoryFileOf(params)
	// only a file that is there can lack its pin: none at all is a lot not pinned yet
	if ('refused' in read || !existsSync(file)) return read
	if (pinnedPolicyOf({ records: read.records }) !== undefined) return read
	const values = { file }
	return refusedOf({ template: SETTINGS_PIN_TEXTS.noPin, values, kind: 'no-pin' })
}

/** The repository records of the lot folder, none without a file; any line that does not read refuses. */
export function readRepositoryRecords(params: { lotFolder: string }): SettingsRecordsRead {
	const file = repositoryFileOf(params)
	let content: string
	try {
		content = readFileSync(file, 'utf8')
	} catch (error) {
		if (errorCodeOf(error) === 'ENOENT') return { records: [] }
		const values = { file, reason: errorReasonOf(error) }
		return refusedOf({ template: SETTINGS_PIN_TEXTS.unreadRecords, values, kind: 'unreadable' })
	}
	const lines = content.split('\n')
	// the text after the last line feed is a line without its end: never trusted, even when it parses
	const torn = lines.pop()
	const parsed = lines.filter((text) => text !== '').map((text) => parseRecord({ text }))
	const records = parsed.filter((record) => record !== undefined)
	const unreadable = (torn === undefined || torn === '' ? 0 : 1) + parsed.length - records.length
	if (unreadable > 0) {
		const values = { file, count: String(unreadable) }
		return refusedOf({ template: SETTINGS_PIN_TEXTS.unreadableLines, values, kind: 'unreadable' })
	}
	return { records }
}

/**
 * The personal records of a lot, each as changed or not against the readable one before it: no hash leaves. A line that
 * does not read is counted, never refused.
 */
export function readPersonalChanges(params: {
	commonFolder: string
	lot: string
}): PersonalChangesRead {
	const file = personalRecordsFileOf(params)
	let content: string
	try {
		content = readFileSync(file, 'utf8')
	} catch (error) {
		if (errorCodeOf(error) === 'ENOENT') return { changes: [], unreadable: 0 }
		const values = { file, reason: errorReasonOf(error) }
		return { refused: fillMessage({ template: SETTINGS_PIN_TEXTS.unreadRecords, values }) }
	}
	const lines = content.split('\n').filter((text) => text !== '')
	const records = lines
		.map((text) => parsePersonalRecord({ text }))
		.filter((record) => record !== undefined)
	const changes = records.map(function changeOf({ at, op, run, personal }, index) {
		const changed = index > 0 && records[index - 1].personal !== personal
		return { at, op, ...(run !== undefined && { run }), changed }
	})
	return { changes, unreadable: lines.length - records.length }
}

/** The policy hash that rules: the last re-pin's, else the first pin's; undefined without either. */
export function pinnedPolicyOf(params: {
	records: readonly RepositoryRecord[]
}): { policy: string | null } | undefined {
	const ruling =
		params.records.filter((record) => record.op === 'repin').at(-1) ??
		params.records.find((record) => record.op === 'pin')
	return ruling === undefined ? undefined : { policy: ruling.policy }
}

/** The personal records of a lot, in the git common folder. */
export function personalRecordsFileOf(params: { commonFolder: string; lot: string }): string {
	return join(params.commonFolder, PERSONAL_RECORDS_FOLDER, `${params.lot}.jsonl`)
}

/** The repository records of a lot, in its folder. */
export function repositoryFileOf(params: { lotFolder: string }): string {
	return join(params.lotFolder, STORE_FILES.settings)
}

function lineOf(record: object): Buffer {
	return Buffer.from(`${JSON.stringify(record)}\n`, 'utf8')
}

/** The personal record a line holds; undefined when it does not read as one. */
function parsePersonalRecord(params: { text: string }): PersonalRecord | undefined {
	const value = parsedOf(params)
	if (value === undefined) return undefined
	const { schema, at, op, run, personal, ...rest } = value
	const known = SETTINGS_RECORD_OPS.find((name) => name === op)
	if (known === undefined || schema !== SETTINGS_RECORD_SCHEMA || Object.keys(rest).length > 0)
		return undefined
	if (typeof at !== 'string' || typeof personal !== 'string') return undefined
	if (known !== 'run') return run === undefined ? { at, op: known, personal } : undefined
	return isSignedText(run) ? { at, op: known, run, personal } : undefined
}

/** The object a line holds; undefined for a line that is no JSON object. */
function parsedOf(params: { text: string }): Record<string, unknown> | undefined {
	let value: unknown
	try {
		value = JSON.parse(params.text)
	} catch {
		return undefined
	}
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
	return value as Record<string, unknown>
}

function refusedOf(params: {
	template: string
	values: Record<string, string>
	kind: 'no-pin' | 'unreadable'
}): SettingsRecordsRead {
	return { refused: fillMessage(params), kind: params.kind }
}

/** The repository record a line holds; undefined when it does not read as one. */
function parseRecord(params: { text: string }): RepositoryRecord | undefined {
	const value = parsedOf(params)
	return value !== undefined && isRepositoryRecord(value) ? value : undefined
}

function isRepositoryRecord(
	record: Record<string, unknown>,
): record is Record<string, unknown> & RepositoryRecord {
	const op = SETTINGS_RECORD_OPS.find((known) => known === record.op)
	if (op === undefined || record.schema !== SETTINGS_RECORD_SCHEMA) return false
	const keys: readonly string[] = [...SETTINGS_RECORD_KEYS, ...SETTINGS_RECORD_OP_KEYS[op]]
	if (!Object.keys(record).every((key) => keys.includes(key))) return false
	const { at, code, profiles, policy } = record
	if (typeof at !== 'string' || typeof code !== 'string' || typeof profiles !== 'string')
		return false
	if (policy !== null && typeof policy !== 'string') return false
	return SETTINGS_RECORD_OP_KEYS[op].every((key) => isSignedText(record[key]))
}
