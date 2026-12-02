/** The lot's CI record (`ci.jsonl` in its store folder): append-only, one line per read of the host's checks. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { appendLine } from '../events/write-event.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	CI_RECORD_FILE,
	CI_RECORD_LINE_LIMIT,
	CI_RECORD_NOT_WRITTEN,
	CI_RECORD_SCHEMA,
} from './ci-record.constants.ts'

import type { ChangeRequestChecks, HostRefusal } from '../host/host.types.ts'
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
 * The lines of the lot folder's `ci.jsonl`, oldest first; none without the file, a line that cannot be read left out.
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

/** A line of `ci.jsonl` as a record: none when it is no JSON object of the record's schema and fields. */
function ciRecordOf(line: string): CiRecord[] {
	if (line.trim() === '') return []
	let parsed: unknown
	try {
		parsed = JSON.parse(line)
	} catch {
		return []
	}
	if (typeof parsed !== 'object' || parsed === null) return []
	const record = parsed as Partial<CiRecord>
	return record.schema === CI_RECORD_SCHEMA &&
		typeof record.number === 'number' &&
		typeof record.head === 'string' &&
		typeof record.state === 'string' &&
		Array.isArray(record.checks)
		? [record as CiRecord]
		: []
}
