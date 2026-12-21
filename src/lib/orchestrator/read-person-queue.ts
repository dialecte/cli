import { readFileSync } from 'node:fs'

import { isOneLine } from '../review-rounds/option-checks.ts'
import {
	PERSON_QUEUE_FIELDS,
	PERSON_QUEUE_FILE_LINE,
	PERSON_QUEUE_KINDS,
	PERSON_QUEUE_MESSAGES,
	PERSON_QUEUE_SHAPE,
	PERSON_QUEUE_STATES,
	PERSON_QUEUE_TIME_PATTERN,
} from './person-queue.constants.ts'

import type {
	PersonQueueDamage,
	PersonQueueDriver,
	PersonQueueEntry,
	PersonQueueLine,
	PersonQueueRead,
} from './person-queue.types.ts'

/** The queue file read in its exact shape and folded to the entries still open, grouped per driver. */
export function readPersonQueue(params: { file: string }): PersonQueueRead {
	const text = textOf(params.file)
	if (text === 'missing')
		return { outcome: 'missing', open: 0, closed: 0, drivers: [], damaged: [] }
	if (typeof text !== 'string') return damagedFile(text)
	const lines = text.split('\n')
	if (lines[lines.length - 1] === '') lines.pop()
	const shapeFault = shapeFaultOf(lines[0] ?? '')
	if (shapeFault) return damagedFile(shapeFault)
	const damaged: PersonQueueDamage[] = []
	const entries: { line: PersonQueueLine; number: number }[] = []
	lines.slice(1).forEach(function readLine(text, index) {
		const number = index + 2
		const read = entryOf({ text, number })
		if ('line' in read) entries.push({ line: read.line, number })
		else damaged.push(read.damage)
	})
	const folded = foldOf(entries)
	return {
		outcome: damaged.length > 0 ? 'damaged' : 'read',
		open: folded.open.length,
		closed: folded.closed,
		drivers: driversOf(folded.open),
		damaged,
	}
}

/** The file's text; `missing` when there is no file, or the fault of a file that cannot be read. */
function textOf(file: string): string | 'missing' | PersonQueueDamage {
	try {
		return readFileSync(file, 'utf8')
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code ?? 'UNKNOWN'
		if (code === 'ENOENT') return 'missing'
		return {
			line: PERSON_QUEUE_FILE_LINE,
			code: 'queue-unreadable',
			message: PERSON_QUEUE_MESSAGES.unreadable.replace('{code}', () => code),
		}
	}
}

/** The result for a file that is read as damaged as a whole: nothing folded. */
function damagedFile(damage: PersonQueueDamage): PersonQueueRead {
	return { outcome: 'damaged', open: 0, closed: 0, drivers: [], damaged: [damage] }
}

/** Why line 1 is not this shape's shape line; undefined when it is. */
function shapeFaultOf(first: string): PersonQueueDamage | undefined {
	const shape = parseObject(first)
	if (shape === undefined || typeof shape.shape !== 'string' || !isObject(shape.fields))
		return { line: 1, code: 'shape-missing', message: PERSON_QUEUE_MESSAGES.shapeMissing }
	if (shape.shape !== PERSON_QUEUE_SHAPE)
		return {
			line: 1,
			code: 'shape-unknown',
			message: PERSON_QUEUE_MESSAGES.shapeUnknown.replace('{shape}', () => String(shape.shape)),
		}
	return hasExactlyFields(shape.fields)
		? undefined
		: { line: 1, code: 'shape-unknown', message: PERSON_QUEUE_MESSAGES.shapeFields }
}

/** Whether the object's keys are exactly the queue's field names. */
function hasExactlyFields(object: Record<string, unknown>): boolean {
	const keys = Object.keys(object)
	return (
		keys.length === PERSON_QUEUE_FIELDS.length &&
		PERSON_QUEUE_FIELDS.every((name) => keys.includes(name))
	)
}

/** The text parsed as a JSON object; undefined when it is not one. */
function parseObject(text: string): Record<string, unknown> | undefined {
	try {
		const value: unknown = JSON.parse(text)
		return isObject(value) ? value : undefined
	} catch {
		return undefined
	}
}

/** Whether the value is a JSON object (not null, not an array). */
function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** One line of the file read exactly: the entry it holds, or why it is damaged. */
function entryOf(params: {
	text: string
	number: number
}): { line: PersonQueueLine } | { damage: PersonQueueDamage } {
	const { text, number } = params
	let value: unknown
	try {
		value = JSON.parse(text)
	} catch {
		return { damage: { line: number, code: 'not-json', message: PERSON_QUEUE_MESSAGES.notJson } }
	}
	if (!isObject(value))
		return {
			damage: { line: number, code: 'not-object', message: PERSON_QUEUE_MESSAGES.notObject },
		}
	const fault = fieldFaultOf(value)
	if (fault)
		return {
			damage: {
				line: number,
				code: fault.code,
				field: fault.field,
				message: PERSON_QUEUE_MESSAGES[fault.message].replace('{field}', () => fault.field),
			},
		}
	return { line: value as PersonQueueLine }
}

/** The first fault of an entry object's fields: a missing field, an unknown one, then an invalid value. */
function fieldFaultOf(entry: Record<string, unknown>):
	| {
			code: 'missing-field' | 'unknown-field' | 'invalid-field'
			field: string
			message: 'missingField' | 'unknownField' | 'invalidField'
	  }
	| undefined {
	const missing = PERSON_QUEUE_FIELDS.find((name) => !(name in entry))
	if (missing) return { code: 'missing-field', field: missing, message: 'missingField' }
	const unknown = Object.keys(entry).find((name) => !PERSON_QUEUE_FIELDS.includes(name))
	if (unknown) return { code: 'unknown-field', field: unknown, message: 'unknownField' }
	const invalid = PERSON_QUEUE_FIELDS.find((name) => !isValidField({ name, entry }))
	return invalid ? { code: 'invalid-field', field: invalid, message: 'invalidField' } : undefined
}

/** Whether the field of the entry holds a value its shape allows. */
function isValidField(params: { name: string; entry: Record<string, unknown> }): boolean {
	const value = params.entry[params.name]
	if (params.name === 'lot')
		return value === null || (typeof value === 'string' && isOneLine(value))
	if (params.name === 'kind') return typeof value === 'string' && PERSON_QUEUE_KINDS.includes(value)
	if (params.name === 'state')
		return typeof value === 'string' && PERSON_QUEUE_STATES.includes(value)
	if (params.name === 'time') return isUtcTime(value)
	return typeof value === 'string' && isOneLine(value)
}

/** Whether the value is an ISO-8601 UTC time of a real date. */
function isUtcTime(value: unknown): boolean {
	if (typeof value !== 'string' || !PERSON_QUEUE_TIME_PATTERN.test(value)) return false
	const date = new Date(value)
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value.slice(0, 10)
}

/**
 * The entries still open and the count of closed keys: the last line of a (lot, text) key in file order decides;
 * consecutive open lines make one entry, its `since` and position those of the first line of the unbroken run.
 */
function foldOf(entries: { line: PersonQueueLine; number: number }[]): {
	open: PersonQueueEntry[]
	closed: number
} {
	const keys = new Map<string, PersonQueueEntry | undefined>()
	for (const { line, number } of entries) {
		const key = JSON.stringify([line.lot, line.text])
		const current = keys.get(key)
		if (line.state !== 'open') keys.set(key, undefined)
		else if (current) current.lines.push(number)
		else
			keys.set(key, {
				driver: line.driver,
				lot: line.lot,
				kind: line.kind,
				text: line.text,
				since: line.time,
				lines: [number],
			})
	}
	const values = [...keys.values()]
	const open = values.filter((entry): entry is PersonQueueEntry => entry !== undefined)
	return { open, closed: values.length - open.length }
}

/** The open entries grouped per driver: drivers in the order of their first entry's position, entries in position order. */
function driversOf(open: PersonQueueEntry[]): PersonQueueDriver[] {
	const drivers: PersonQueueDriver[] = []
	const ordered = [...open].sort((left, right) => (left.lines[0] ?? 0) - (right.lines[0] ?? 0))
	for (const entry of ordered) {
		const driver = drivers.find((candidate) => candidate.driver === entry.driver)
		if (driver) driver.entries.push(entry)
		else drivers.push({ driver: entry.driver, entries: [entry] })
	}
	return drivers
}
