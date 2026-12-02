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
