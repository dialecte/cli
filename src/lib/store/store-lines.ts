/** The JSON-lines files of the lot store: read one object per line, append one object per line. */
import { existsSync, readFileSync } from 'node:fs'

import { EVENT_LINE_LIMIT } from '../events/events.constants.ts'
import { appendLine } from '../events/write-event.ts'
import { runningJudge } from '../judge/running-judge.ts'

/** The JSON objects of a JSON-lines store file, oldest first; none without the file. A line that does not parse is skipped. */
export function readStoreLines<Line>(params: { file: string }): Line[] {
	if (!existsSync(params.file)) return []
	return readFileSync(params.file, 'utf8')
		.split('\n')
		.flatMap(function parsedOf(text) {
			if (text.trim() === '') return []
			try {
				const parsed: unknown = JSON.parse(text)
				return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
					? [parsed as Line]
					: []
			} catch {
				return []
			}
		})
}

/** One object appended to a JSON-lines store file as one line naming the running judge, in one write. */
export function appendStoreLine(params: { file: string; line: object }): void {
	appendLine({
		file: params.file,
		line: Buffer.from(`${JSON.stringify({ ...params.line, judge: runningJudge() })}\n`, 'utf8'),
		limit: EVENT_LINE_LIMIT,
	})
}
