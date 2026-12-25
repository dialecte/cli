/** The card's `reviews` row data: the judging-station ends of a lot folder, read through `readEvents` (file reads only). */
import { join } from 'node:path'

import { lotFolderOf } from '../store/lot-folder.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { readEvents } from './read-events.ts'
import { STATION_END_KIND } from './station-reviews.constants.ts'
import { isAgainWord, isJudging, isOwnWordVerdict } from './station-words.ts'

import type { LotEvent } from './event.types.ts'
import type { StationReviews } from './station-reviews.types.ts'

/** Whether an event is the end of a judging station. */
function isJudgingEnd(event: LotEvent): boolean {
	return (
		event.kind === STATION_END_KIND &&
		typeof event.station === 'string' &&
		isJudging({ station: event.station })
	)
}

/** Whether a judging end carries the runner's attestation. */
function isRunByRunner(end: LotEvent): boolean {
	return end.runner !== undefined
}

/** Whether a judging end is a hand end with a word of its own (1a stamps nothing: every such end is before the rule). */
function isByHandBeforeRule(end: LotEvent): boolean {
	return end.runner === undefined && isOwnWordVerdict({ verdict: end.verdict })
}

/** Whether a judging end asks its station to run again (`failed` or `limit`). */
function isReroll(end: LotEvent): boolean {
	return isAgainWord({ verdict: end.verdict })
}

/**
 * The judging ends of a lot folder's `events.jsonl` by who ran them; undefined when it holds no judging end. The file is
 * read as every other events reader reads it: no file or a folder at its path holds no event, a damaged or torn line is
 * skipped.
 */
export function readStationReviews(params: { folder: string }): StationReviews | undefined {
	const lotFolder = lotFolderOf({ folder: params.folder })
	if (lotFolder === undefined) return undefined
	const ends = readEvents({ file: join(lotFolder, STORE_FILES.events) }).events.filter(isJudgingEnd)
	if (ends.length === 0) return undefined
	return {
		ends: ends.length,
		byRunner: ends.filter(isRunByRunner).length,
		byHandBeforeRule: ends.filter(isByHandBeforeRule).length,
		rerolls: ends.filter(isReroll).length,
	}
}
