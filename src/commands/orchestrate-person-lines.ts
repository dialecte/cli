/**
 * `orchestrate person-lines` (P5, step 3): the open entries of a queue file per driver, each open line judged by
 * `lineReadinessOf`, as text or the versioned JSON document. Exit 0 only when the file read with no damage.
 */
import { resolve } from 'node:path'

import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { readPersonQueue } from '../lib/orchestrator/read-person-queue.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { lineReadinessOf } from './orchestrate-line-readiness.ts'
import {
	PERSON_LINES_JSON_SCHEMA,
	PERSON_LINES_TEXTS,
	PERSON_LINES_WORDS,
} from './orchestrate-person-lines.constants.ts'

import type {
	OrchestratePersonLines,
	OrchestratePersonLinesReadiness,
} from '../factory/json-schema/generated/orchestrate-person-lines.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { PersonQueueEntry, PersonQueueRead } from '../lib/orchestrator/person-queue.types.ts'
import type {
	JudgedDriver,
	OrchestratePersonLinesParams,
} from './orchestrate-person-lines.types.ts'

/** The person queue listing: the file read, each open line judged without running it, printed as asked. */
export function orchestratePersonLines(params: OrchestratePersonLinesParams): CommandResult {
	const queue = resolve(params.cwd, params.queue)
	const read = readPersonQueue({ file: queue })
	const drivers = read.drivers.map(function judgedDriver(driver) {
		return {
			driver: driver.driver,
			entries: driver.entries.map(function judgedEntry(entry) {
				return { entry, readiness: readinessOf({ entry, params }) }
			}),
		}
	})
	const exitCode = read.outcome === 'read' ? 0 : 1
	if (params.json) return { exitCode, output: jsonOf(documentOf({ queue, read, drivers })) }
	return { exitCode, output: textOf(linesOf({ queue, read, drivers })) }
}

/** What the open entry would do: nothing is judged for a question. */
function readinessOf(options: {
	entry: PersonQueueEntry
	params: OrchestratePersonLinesParams
}): OrchestratePersonLinesReadiness | null {
	if (options.entry.kind !== 'line') return null
	return lineReadinessOf({
		text: options.entry.text,
		host: options.params.host,
		sharedTemporaryRoots: options.params.sharedTemporaryRoots,
	})
}

/** The `--json` document. */
function documentOf(options: {
	queue: string
	read: PersonQueueRead
	drivers: JudgedDriver[]
}): OrchestratePersonLines {
	const { read } = options
	return {
		schema: PERSON_LINES_JSON_SCHEMA,
		queue: options.queue,
		outcome: read.outcome,
		open: read.open,
		closed: read.closed,
		drivers: options.drivers.map(function jsonDriver(driver) {
			return {
				driver: driver.driver,
				entries: driver.entries.map(function jsonEntry({ entry, readiness }) {
					return {
						kind: entry.kind,
						lot: entry.lot,
						text: entry.text,
						since: entry.since,
						lines: entry.lines,
						readiness,
					}
				}),
			}
		}),
		damaged: read.damaged,
	}
}

/** The printed lines (escaped once by `textOf`). */
function linesOf(options: {
	queue: string
	read: PersonQueueRead
	drivers: JudgedDriver[]
}): string[] {
	const { queue, read } = options
	const fileFault = read.damaged.find(function isFileFault(damage) {
		return (
			damage.code === 'shape-missing' ||
			damage.code === 'shape-unknown' ||
			damage.code === 'queue-unreadable'
		)
	})
	if (read.outcome === 'missing' || fileFault !== undefined) {
		const why =
			read.outcome === 'missing'
				? PERSON_LINES_TEXTS.noSuchFile
				: fileFault?.code === 'shape-missing'
					? PERSON_LINES_TEXTS.notShapeLine
					: (fileFault?.message ?? '')
		return [fillMessage({ template: PERSON_LINES_TEXTS.fileRefused, values: { queue, why } })]
	}
	const damageLines = read.damaged.map(function damageLine(damage) {
		return fillMessage({
			template: PERSON_LINES_TEXTS.damage,
			values: { line: String(damage.line), message: damage.message },
		})
	})
	const counts = { closed: String(read.closed), damaged: String(read.damaged.length) }
	if (read.open === 0)
		return [
			fillMessage({ template: PERSON_LINES_TEXTS.nothingOpen, values: { queue, ...counts } }),
			...damageLines,
		]
	const lineCount = options.drivers.reduce(
		(sum, driver) => sum + driver.entries.filter(({ entry }) => entry.kind === 'line').length,
		0,
	)
	const questionCount = read.open - lineCount
	return [
		fillMessage({
			template: PERSON_LINES_TEXTS.header,
			values: {
				queue,
				open: String(read.open),
				lines: String(lineCount),
				lineWord: wordOf({ count: lineCount, words: PERSON_LINES_WORDS.line }),
				questions: String(questionCount),
				questionWord: wordOf({ count: questionCount, words: PERSON_LINES_WORDS.question }),
				...counts,
			},
		}),
		...options.drivers.flatMap(function driverLines(driver) {
			return [driver.driver, ...driver.entries.flatMap(entryLinesOf)]
		}),
		...damageLines,
	]
}

/** The singular or the plural word of a count. */
function wordOf(options: { count: number; words: readonly [string, string] }): string {
	return options.count === 1 ? options.words[0] : options.words[1]
}

/** The lines of one entry: its head, then its text, held with its reasons when the verb would refuse it. */
function entryLinesOf(judged: {
	entry: PersonQueueEntry
	readiness: OrchestratePersonLinesReadiness | null
}): string[] {
	const { entry, readiness } = judged
	const head = fillMessage({
		template: PERSON_LINES_TEXTS.entry,
		values: { kind: entry.kind, lot: entry.lot ?? PERSON_LINES_TEXTS.laneWide, since: entry.since },
	})
	const body = fillMessage({ template: PERSON_LINES_TEXTS.body, values: { text: entry.text } })
	if (readiness === null) return [head, body]
	if (readiness.state === 'ready') return [head + PERSON_LINES_TEXTS.entryReady, body]
	if (readiness.state === 'unchecked')
		return [
			head +
				fillMessage({
					template: PERSON_LINES_TEXTS.entryUnchecked,
					values: { why: readiness.reasons.join('; ') },
				}),
			body,
		]
	return [
		head + PERSON_LINES_TEXTS.entryRefused,
		fillMessage({ template: PERSON_LINES_TEXTS.held, values: { text: entry.text } }),
		...readiness.reasons.map((reason) =>
			fillMessage({ template: PERSON_LINES_TEXTS.reason, values: { reason } }),
		),
	]
}
