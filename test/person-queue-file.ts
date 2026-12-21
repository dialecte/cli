import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from './scratch-repository.ts'

import type { PersonQueueLine } from '../src/lib/orchestrator/person-queue.types.ts'

/** The shape line of the person queue, as the real file holds it. */
function shapeLine(): string {
	return JSON.stringify({
		shape: 'person-queue/1',
		fields: {
			driver: 'session name of the driver writing the line',
			lot: 'lot id, or null for a lane-wide item',
			kind: 'line | question',
			text: 'the person line (a filled-in command) or the question, one line',
			state: 'open | done | withdrawn',
			time: 'ISO-8601 UTC',
		},
		rules:
			'append-only; a state change is a new line with the same lot + text; skip this shape line; retired by P5 (12-17 item 9.3)',
	})
}

/**
 * Writes a whole queue file in a new temporary folder and returns its path: `head` (the real shape line unless
 * given), then each of `lines` (an entry written as JSON, or a text written as it is), one per line.
 */
export function writeQueueFile(params: {
	lines: (PersonQueueLine | string)[]
	head?: string
}): string {
	const folder = temporaryFolder('dialecte-person-queue-')
	const file = join(folder, 'PERSON-QUEUE.jsonl')
	const text = [params.head ?? shapeLine(), ...params.lines.map(lineOf)].join('\n')
	writeFileSync(file, `${text}\n`)
	return file
}

/** The text of one line of a queue file. */
function lineOf(line: PersonQueueLine | string): string {
	return typeof line === 'string' ? line : JSON.stringify(line)
}
