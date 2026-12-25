/** The card's `reviews` row data: the judging-station ends of a lot folder, read in file order (file reads only). */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotFolderOf } from '../store/lot-folder.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { STATION_END_KIND } from './station-reviews.constants.ts'
import { isAgainWord, isJudging, isOwnWordVerdict } from './station-words.ts'

import type { StationReviews } from './station-reviews.types.ts'

/** The judging station ends of a file's text, in file order; a line that does not read is skipped. */
function judgingEndsOf(params: { content: string }): Record<string, unknown>[] {
	const ends: Record<string, unknown>[] = []
	for (const line of params.content.split('\n')) {
		if (line === '') continue
		let value: unknown
		try {
			value = JSON.parse(line)
		} catch {
			continue
		}
		if (typeof value !== 'object' || value === null) continue
		const event = value as Record<string, unknown>
		if (
			event.kind === STATION_END_KIND &&
			typeof event.station === 'string' &&
			isJudging({ station: event.station })
		)
			ends.push(event)
	}
	return ends
}

/** The judging ends of a lot folder's `events.jsonl` by who ran them; undefined when it holds no judging end. */
export function readStationReviews(params: { folder: string }): StationReviews | undefined {
	const lotFolder = lotFolderOf({ folder: params.folder })
	if (lotFolder === undefined) return undefined
	const file = join(lotFolder, STORE_FILES.events)
	if (!existsSync(file)) return undefined
	const ends = judgingEndsOf({ content: readFileSync(file, 'utf8') })
	if (ends.length === 0) return undefined
	return {
		ends: ends.length,
		byRunner: ends.filter((end) => end.runner !== undefined).length,
		// 1a stamps nothing: every own-word end without `runner` is before the rule (1b adds the stamp boundary)
		byHandBeforeRule: ends.filter(
			(end) => end.runner === undefined && isOwnWordVerdict({ verdict: end.verdict }),
		).length,
		rerolls: ends.filter((end) => isAgainWord({ verdict: end.verdict })).length,
	}
}
