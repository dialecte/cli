import { join } from 'node:path'

import { writeQueueFile } from '../../../test/person-queue-file.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { readPersonQueue } from './read-person-queue.ts'

import { describe, expect, it } from 'vitest'

import type { PersonQueueEntry, PersonQueueLine, PersonQueueRead } from './person-queue.types.ts'

describe('readPersonQueue', () => {
	const APPROVE = 'cd /work/cli && dialecte lot approve 0700-cli-a --by person-a'

	/** One line of a queue: the defaults of an open approve line of `driver-a`, with `over` on top. */
	function line(over: Partial<PersonQueueLine>): PersonQueueLine {
		return {
			driver: 'driver-a',
			lot: '0700-cli-a',
			kind: 'line',
			text: APPROVE,
			state: 'open',
			time: '2026-12-20T01:00:00Z',
			...over,
		}
	}

	/** The entry a line gives once folded, from the file lines `lines`. */
	function entry(params: {
		of: PersonQueueLine
		lines: number[]
		since?: string
	}): PersonQueueEntry {
		const { driver, lot, kind, text, time } = params.of
		return { driver, lot, kind, text, since: params.since ?? time, lines: params.lines }
	}

	const FIRST = line({})
	const SECOND = line({
		driver: 'driver-b',
		lot: '0701-cli-b',
		text: 'second',
		time: '2026-12-20T01:10:00Z',
	})
	const THIRD = line({ lot: '0702-cli-c', text: 'third', time: '2026-12-20T01:20:00Z' })
	const SHAPE_FIELDS = {
		driver: 'd',
		lot: 'l',
		kind: 'k',
		text: 't',
		state: 's',
		time: 'i',
	}

	const CASES: Record<string, { file: () => string; expected: PersonQueueRead }> = {
		'Q-1: three open entries of driver-a, driver-b, driver-a → two driver groups in first-position order, entries in file order':
			{
				file: () => writeQueueFile({ lines: [FIRST, SECOND, THIRD] }),
				expected: {
					outcome: 'read',
					open: 3,
					closed: 0,
					drivers: [
						{
							driver: 'driver-a',
							entries: [entry({ of: FIRST, lines: [2] }), entry({ of: THIRD, lines: [4] })],
						},
						{ driver: 'driver-b', entries: [entry({ of: SECOND, lines: [3] })] },
					],
					damaged: [],
				},
			},
		'Q-2: an open line then a done line of one lot and text → nothing open, one closed': {
			file: () =>
				writeQueueFile({ lines: [FIRST, line({ state: 'done', time: '2026-12-20T02:00:00Z' })] }),
			expected: { outcome: 'read', open: 0, closed: 1, drivers: [], damaged: [] },
		},
		'Q-3: open, withdrawn, then open again of one key → open, since the reopening line, its line only':
			{
				file: () =>
					writeQueueFile({
						lines: [
							FIRST,
							line({ state: 'withdrawn', time: '2026-12-20T02:00:00Z' }),
							line({ time: '2026-12-20T03:00:00Z' }),
						],
					}),
				expected: {
					outcome: 'read',
					open: 1,
					closed: 0,
					drivers: [
						{
							driver: 'driver-a',
							entries: [entry({ of: FIRST, lines: [4], since: '2026-12-20T03:00:00Z' })],
						},
					],
					damaged: [],
				},
			},
		'Q-4: two open lines of one key from two drivers → one entry under the first driver, its since, both lines':
			{
				file: () =>
					writeQueueFile({
						lines: [FIRST, line({ driver: 'driver-b', time: '2026-12-20T02:00:00Z' })],
					}),
				expected: {
					outcome: 'read',
					open: 1,
					closed: 0,
					drivers: [{ driver: 'driver-a', entries: [entry({ of: FIRST, lines: [2, 3] })] }],
					damaged: [],
				},
			},
		'Q-5: the same text with no lot and with a lot id → two entries': {
			file: () => writeQueueFile({ lines: [line({ lot: null, kind: 'question' }), FIRST] }),
			expected: {
				outcome: 'read',
				open: 2,
				closed: 0,
				drivers: [
					{
						driver: 'driver-a',
						entries: [
							entry({ of: line({ lot: null, kind: 'question' }), lines: [2] }),
							entry({ of: FIRST, lines: [3] }),
						],
					},
				],
				damaged: [],
			},
		},
		'Q-6: times opposite to the file order → folded by file order': {
			file: () =>
				writeQueueFile({
					lines: [
						line({ time: '2026-12-20T03:00:00Z' }),
						line({ state: 'done', time: '2026-12-20T01:00:00Z' }),
						line({ lot: '0701-cli-b', state: 'done', time: '2026-12-20T03:00:00Z' }),
						line({ lot: '0701-cli-b', time: '2026-12-20T01:00:00Z' }),
					],
				}),
			expected: {
				outcome: 'read',
				open: 1,
				closed: 1,
				drivers: [
					{
						driver: 'driver-a',
						entries: [
							entry({ of: line({ lot: '0701-cli-b', time: '2026-12-20T01:00:00Z' }), lines: [5] }),
						],
					},
				],
				damaged: [],
			},
		},
		'Q-7: nine damaged lines → each listed with its line, code and field, the valid line still folded':
			{
				file: () =>
					writeQueueFile({
						lines: [
							FIRST,
							'not json',
							'',
							'[1]',
							JSON.stringify({
								driver: 'd',
								lot: null,
								kind: 'line',
								text: 't',
								time: '2026-12-20T01:00:00Z',
							}),
							JSON.stringify({ ...FIRST, note: 'x' }),
							JSON.stringify({ ...FIRST, kind: 'ask' }),
							JSON.stringify({ ...FIRST, state: 'closed' }),
							JSON.stringify({ ...FIRST, time: '2026-12-20 01:00' }),
							JSON.stringify({ ...FIRST, text: '' }),
						],
					}),
				expected: {
					outcome: 'damaged',
					open: 1,
					closed: 0,
					drivers: [{ driver: 'driver-a', entries: [entry({ of: FIRST, lines: [2] })] }],
					damaged: [
						{ line: 3, code: 'not-json', message: 'not valid JSON' },
						{ line: 4, code: 'not-json', message: 'not valid JSON' },
						{ line: 5, code: 'not-object', message: 'not a JSON object' },
						{ line: 6, code: 'missing-field', field: 'state', message: 'missing field state' },
						{ line: 7, code: 'unknown-field', field: 'note', message: 'unknown field note' },
						{ line: 8, code: 'invalid-field', field: 'kind', message: 'invalid field kind' },
						{ line: 9, code: 'invalid-field', field: 'state', message: 'invalid field state' },
						{ line: 10, code: 'invalid-field', field: 'time', message: 'invalid field time' },
						{ line: 11, code: 'invalid-field', field: 'text', message: 'invalid field text' },
					],
				},
			},
		'Q-8a: the real shape line, with its rules key → read': {
			file: () => writeQueueFile({ lines: [FIRST] }),
			expected: {
				outcome: 'read',
				open: 1,
				closed: 0,
				drivers: [{ driver: 'driver-a', entries: [entry({ of: FIRST, lines: [2] })] }],
				damaged: [],
			},
		},
		'Q-8b: no shape line, an entry first → shape-missing, nothing folded': {
			file: () => writeQueueFile({ head: JSON.stringify(FIRST), lines: [SECOND] }),
			expected: {
				outcome: 'damaged',
				open: 0,
				closed: 0,
				drivers: [],
				damaged: [{ line: 1, code: 'shape-missing', message: 'not a shape line' }],
			},
		},
		'Q-8c: shape person-queue/2 → shape-unknown, nothing folded': {
			file: () =>
				writeQueueFile({
					head: JSON.stringify({ shape: 'person-queue/2', fields: SHAPE_FIELDS }),
					lines: [FIRST],
				}),
			expected: {
				outcome: 'damaged',
				open: 0,
				closed: 0,
				drivers: [],
				damaged: [
					{
						line: 1,
						code: 'shape-unknown',
						message: 'shape person-queue/2 is not person-queue/1: upgrade the cli',
					},
				],
			},
		},
		'Q-8d: shape person-queue/1 with a seventh field → shape-unknown, nothing folded': {
			file: () =>
				writeQueueFile({
					head: JSON.stringify({ shape: 'person-queue/1', fields: { ...SHAPE_FIELDS, note: 'n' } }),
					lines: [FIRST],
				}),
			expected: {
				outcome: 'damaged',
				open: 0,
				closed: 0,
				drivers: [],
				damaged: [
					{
						line: 1,
						code: 'shape-unknown',
						message: 'the shape line names other fields: upgrade the cli',
					},
				],
			},
		},
		'Q-8e: an empty file → shape-missing': {
			file: () => writeQueueFile({ head: '', lines: [] }),
			expected: {
				outcome: 'damaged',
				open: 0,
				closed: 0,
				drivers: [],
				damaged: [{ line: 1, code: 'shape-missing', message: 'not a shape line' }],
			},
		},
		'Q-9a: no file at the path → missing': {
			file: () => join(temporaryFolder('dialecte-person-queue-'), 'PERSON-QUEUE.jsonl'),
			expected: { outcome: 'missing', open: 0, closed: 0, drivers: [], damaged: [] },
		},
		'Q-9b: a folder at the path → damaged, queue-unreadable with the error code': {
			file: () => temporaryFolder('dialecte-person-queue-'),
			expected: {
				outcome: 'damaged',
				open: 0,
				closed: 0,
				drivers: [],
				damaged: [{ line: 0, code: 'queue-unreadable', message: 'cannot be read: EISDIR' }],
			},
		},
	}

	it.each(Object.entries(CASES))('%s', (_title, row) => {
		expect(readPersonQueue({ file: row.file() })).toEqual(row.expected)
	})
})
