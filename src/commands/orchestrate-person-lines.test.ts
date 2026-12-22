/**
 * `orchestrate person-lines` (P5, step 3): the open entries of a queue file per driver, each approve line checked
 * through the verb's own readers, as text and as the versioned JSON document, with the exit codes of a damaged or
 * missing file. One recording host serves every line, the case lots being whole scratch repositories.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { REVIEWER } from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { writeQueueFile } from '../../test/person-queue-file.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { faultLinesOf, schemaFaultsOf } from '../factory/json-schema/schema-faults.ts'
import { orchestratePersonLines } from './orchestrate-person-lines.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema } from '../factory/json-schema/json-schema.types.ts'
import type { PersonQueueLine } from '../lib/orchestrator/person-queue.types.ts'

const SCHEMA_LABEL = 'orchestrate-person-lines.schema.json'
const SCHEMA_FILE = join(import.meta.dirname, SCHEMA_LABEL)
const QUESTION = 'accept the cut as recommended?'
const STOPPED_REASON = `lot approve: ${LOT_NAME} is canceled: only a lot at work is approved`
const DAMAGED_LINE =
	'{"driver":"driver-b","lot":null,"kind":"question","text":"which cut?","time":"2026-12-20T01:00:00Z"}'

/** A queue line of the case: open unless said otherwise. */
function entryOf(
	params: Partial<PersonQueueLine> & { text: string; time: string },
): PersonQueueLine {
	return { driver: 'driver-a', lot: LOT_NAME, kind: 'line', state: 'open', ...params }
}

/**
 * The case's queue: an approvable lot (ready), a stopped lot (refused before the host), a `lot accept` line
 * (unchecked) and a lane-wide question, plus two closed keys; `extra` lines follow the seven. One host serves them.
 */
function queueCase(params: { extra?: string[] } = {}) {
	const approvable = landedLot()
	const stopped = landedLot({ state: 'canceled' })
	const folder = approvable.workspace.repository
	const readyText = `cd ${folder} && dialecte lot approve ${LOT_NAME} --by ${REVIEWER}`
	const refusedText = `cd ${stopped.workspace.repository} && dialecte lot approve ${LOT_NAME} --by ${REVIEWER}`
	const uncheckedText = `cd ${folder} && dialecte lot accept 4 --lot ${LOT_NAME} --by ${REVIEWER}`
	const { host } = recordingHost({
		existing: approvable.changeRequest,
		checks: {
			head: approvable.head,
			state: 'green',
			failing: [],
			pending: [],
			checks: [{ name: 'ci-ok', outcome: 'passed' }],
		},
	})
	const queue = writeQueueFile({
		lines: [
			entryOf({ text: readyText, time: '2026-12-20T01:20:00Z' }),
			entryOf({ text: refusedText, time: '2026-12-20T01:30:00Z' }),
			entryOf({
				driver: 'driver-b',
				lot: null,
				kind: 'question',
				text: QUESTION,
				time: '2026-12-20T00:40:00Z',
			}),
			entryOf({ driver: 'driver-b', text: uncheckedText, time: '2026-12-20T01:40:00Z' }),
			entryOf({
				driver: 'driver-b',
				lot: null,
				kind: 'question',
				text: 'old question?',
				time: '2026-12-20T00:10:00Z',
			}),
			entryOf({
				driver: 'driver-b',
				lot: null,
				kind: 'question',
				text: 'old question?',
				state: 'done',
				time: '2026-12-20T00:50:00Z',
			}),
			entryOf({
				lot: null,
				text: 'cd /gone && dialecte lot start x',
				state: 'withdrawn',
				time: '2026-12-20T00:20:00Z',
			}),
			...(params.extra ?? []),
		],
	})
	return { queue, host, folder, readyText, refusedText, uncheckedText }
}

/** The verb's answer for `queue`, the case's host and no shared temporary roots. */
function listing(params: {
	queue: string
	json: boolean
	host?: ReturnType<typeof queueCase>['host']
}) {
	return orchestratePersonLines({
		cwd: temporaryFolder('dialecte-person-lines-cwd-'),
		queue: params.queue,
		json: params.json,
		host: params.host,
		sharedTemporaryRoots: [],
	})
}

/** The text V-1 expects for `queue`, with `damaged` damaged lines in its header and `tail` lines after the entries. */
function expectedText(params: {
	queue: string
	readyText: string
	refusedText: string
	uncheckedText: string
	damaged?: number
	tail?: string[]
}): string {
	return [
		`person queue ${params.queue}: 4 open (3 lines, 1 question), 2 closed, ${params.damaged ?? 0} damaged`,
		'driver-a',
		`  line ${LOT_NAME} · open since 2026-12-20T01:20:00Z · ready`,
		`    ${params.readyText}`,
		`  line ${LOT_NAME} · open since 2026-12-20T01:30:00Z · would refuse`,
		`    held: ${params.refusedText}`,
		`    reason: ${STOPPED_REASON}`,
		'driver-b',
		'  question lane · open since 2026-12-20T00:40:00Z',
		`    ${QUESTION}`,
		`  line ${LOT_NAME} · open since 2026-12-20T01:40:00Z · not checked (not an approve line)`,
		`    ${params.uncheckedText}`,
		...(params.tail ?? []),
	].join('\n')
}

/** The whole JSON document V-2 expects for the case. */
function expectedJson(params: ReturnType<typeof queueCase>) {
	return {
		schema: 1,
		queue: params.queue,
		outcome: 'read',
		open: 4,
		closed: 2,
		drivers: [
			{
				driver: 'driver-a',
				entries: [
					{
						kind: 'line',
						lot: LOT_NAME,
						text: params.readyText,
						since: '2026-12-20T01:20:00Z',
						lines: [2],
						readiness: { state: 'ready', verb: 'approve', reasons: [] },
					},
					{
						kind: 'line',
						lot: LOT_NAME,
						text: params.refusedText,
						since: '2026-12-20T01:30:00Z',
						lines: [3],
						readiness: { state: 'refused', verb: 'approve', reasons: [STOPPED_REASON] },
					},
				],
			},
			{
				driver: 'driver-b',
				entries: [
					{
						kind: 'question',
						lot: null,
						text: QUESTION,
						since: '2026-12-20T00:40:00Z',
						lines: [4],
						readiness: null,
					},
					{
						kind: 'line',
						lot: LOT_NAME,
						text: params.uncheckedText,
						since: '2026-12-20T01:40:00Z',
						lines: [5],
						readiness: { state: 'unchecked', verb: null, reasons: ['not an approve line'] },
					},
				],
			},
		],
		damaged: [],
	}
}

/** The faults of `value` against the shipped person-lines schema (its absence is a fault). */
function faultsOf(value: unknown): string[] {
	try {
		const schema = JSON.parse(readFileSync(SCHEMA_FILE, 'utf8')) as JsonSchema
		return faultLinesOf({
			faults: schemaFaultsOf({ value, schema, schemas: { [SCHEMA_LABEL]: schema } }),
		})
	} catch (error) {
		return [String(error)]
	}
}

describe('orchestrate person-lines', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('V-1 a ready, a refused, an unchecked line and a question -> the text of the design, exit 0', () => {
		const queued = queueCase()

		expect(listing({ queue: queued.queue, json: false, host: queued.host })).toEqual({
			exitCode: 0,
			output: expectedText(queued),
		})
	})

	it('V-2 the same with --json -> the whole document, valid against the schema; the schema refuses a copy without schema or with state maybe', () => {
		const queued = queueCase()
		const result = listing({ queue: queued.queue, json: true, host: queued.host })
		const document = JSON.parse(result.output) as ReturnType<typeof expectedJson>
		const { schema: _schema, ...withoutSchema } = document
		const maybe = structuredClone(document) as unknown as {
			drivers: { entries: { readiness: { state: string } }[] }[]
		}
		const first = maybe.drivers[0]?.entries[0]
		if (first) first.readiness.state = 'maybe'

		expect({
			exitCode: result.exitCode,
			document,
			faults: faultsOf(document),
			withoutSchema: faultsOf(withoutSchema),
			maybe: faultsOf(maybe).map((fault) => fault.startsWith('$.drivers[0].entries[0].readiness')),
		}).toEqual({
			exitCode: 0,
			document: expectedJson(queued),
			faults: [],
			withoutSchema: ['$.schema: missing'],
			maybe: [true],
		})
	})

	it('V-3 the same queue plus a line without state at line 9 -> the entries, then the damage line, exit 1, outcome damaged', () => {
		const queued = queueCase({ extra: [DAMAGED_LINE] })
		const text = listing({ queue: queued.queue, json: false, host: queued.host })
		const json = listing({ queue: queued.queue, json: true, host: queued.host })

		expect({
			text,
			json: { exitCode: json.exitCode, outcome: JSON.parse(json.output).outcome },
		}).toEqual({
			text: {
				exitCode: 1,
				output: expectedText({
					...queued,
					damaged: 1,
					tail: ['damage: line 9: missing field state'],
				}),
			},
			json: { exitCode: 1, outcome: 'damaged' },
		})
	})
})

describe('orchestrate person-lines: nothing to list', () => {
	it('V-4a nothing open -> the nothing-open line, exit 0', () => {
		const queue = writeQueueFile({
			lines: [
				entryOf({ text: 'cd /a && dialecte lot start x', time: '2026-12-20T01:00:00Z' }),
				entryOf({
					text: 'cd /a && dialecte lot start x',
					state: 'done',
					time: '2026-12-20T01:10:00Z',
				}),
			],
		})

		expect(listing({ queue, json: false })).toEqual({
			exitCode: 0,
			output: `person queue ${queue}: nothing open, 1 closed, 0 damaged`,
		})
	})

	it('V-4b no file -> the no-such-file line, exit 1', () => {
		const queue = join(temporaryFolder('dialecte-person-lines-none-'), 'PERSON-QUEUE.jsonl')

		expect(listing({ queue, json: false })).toEqual({
			exitCode: 1,
			output: `person queue ${queue}: no such file`,
		})
	})

	it('V-4c shape person-queue/2 -> its upgrade line, exit 1', () => {
		const queue = writeQueueFile({
			head: JSON.stringify({
				shape: 'person-queue/2',
				fields: { driver: '', lot: '', kind: '', text: '', state: '', time: '' },
			}),
			lines: [],
		})

		expect(listing({ queue, json: false })).toEqual({
			exitCode: 1,
			output: `person queue ${queue}: shape person-queue/2 is not person-queue/1: upgrade the cli`,
		})
	})
})
