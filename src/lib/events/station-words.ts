/**
 * The readers of the station word table (`STATION_WORDS`): which words a new end may carry, which stations judge,
 * and the lines that name a row. Pure; no store, no lot.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { AGAIN_VERDICTS } from '../store/next-station.constants.ts'
import { STATION_NEXT_COMMANDS } from '../store/store.constants.ts'
import {
	STATION_FAULTS,
	STATION_VERDICTS,
	STATION_WORDS,
	WORDS_SEPARATOR,
} from './station-event.constants.ts'

import type { StationVerdict } from '../store/next-station.types.ts'

/** Whether a word is in the fixed vocabulary of `verdict`. */
export function isStationVerdict(word: string): word is StationVerdict {
	return (STATION_VERDICTS as readonly string[]).includes(word)
}

/** The row of a station, or undefined for a name with no row. */
function rowOf(params: { station: string }): readonly StationVerdict[] | undefined {
	return Object.hasOwn(STATION_WORDS, params.station)
		? STATION_WORDS[params.station].words
		: undefined
}

/** Whether a word runs a station again (`failed`, `limit`); false for anything that is no text. */
export function isAgainWord(params: { verdict: unknown }): boolean {
	return (
		typeof params.verdict === 'string' &&
		(AGAIN_VERDICTS as readonly string[]).includes(params.verdict)
	)
}

/** Whether a verdict is a word of the end's own: a text that is not an again word. */
export function isOwnWordVerdict(params: { verdict: unknown }): boolean {
	return typeof params.verdict === 'string' && !isAgainWord(params)
}

/** Whether the station's end decides where the walk goes and has no default: it needs a word. */
export function isJudging(params: { station: string }): boolean {
	return Object.hasOwn(STATION_WORDS, params.station) && STATION_WORDS[params.station].judges
}

/**
 * The readers' one predicate: for a judging station a word of its row; for any other station, any stored word
 * (the walk reads those as it always has).
 */
export function isOwnWord(params: { station: string; verdict: string | undefined }): boolean {
	const { station, verdict } = params
	if (!isJudging({ station })) return true
	return (
		verdict !== undefined &&
		isStationVerdict(verdict) &&
		(rowOf({ station })?.includes(verdict) ?? false)
	)
}

/** The words of a station's row that end it, without the again words: `approve|fix-then-repass`; empty for no row. */
export function wordsLineOf(params: { station: string }): string {
	return (rowOf(params) ?? [])
		.filter((word) => !isAgainWord({ verdict: word }))
		.join(WORDS_SEPARATOR)
}

/**
 * The verdict option of a printed end line: for a judging station its words in a placeholder that cannot run
 * pasted (`<approve|back>`); empty for any other station.
 */
export function verdictOptionOf(params: { station: string }): string {
	const { station } = params
	return isJudging({ station })
		? fillMessage({
				template: STATION_NEXT_COMMANDS.verdict,
				values: { words: wordsLineOf({ station }) },
			})
		: ''
}

/** The words that run a station again. */
function againLine(): string {
	return AGAIN_VERDICTS.join(' or ')
}

/**
 * The faults of the word a new end carries, by the row of its station and its exit; none when it is fine. A word
 * outside the vocabulary is the vocabulary fault's alone (`costFaults`).
 */
export function wordFaults(params: {
	station: string
	verdict: string | undefined
	exit: number | undefined
}): string[] {
	const { station, exit } = params
	const verdict =
		params.verdict !== undefined && isStationVerdict(params.verdict) ? params.verdict : undefined
	const row = rowOf({ station })
	const words = wordsLineOf({ station })
	const failing = exit !== undefined && exit !== 0
	const faults: string[] = []
	if (verdict !== undefined && row !== undefined && !row.includes(verdict))
		faults.push(
			fillMessage({
				template: STATION_FAULTS.wordOutsideRow,
				values: { verdict, station, words, again: againLine() },
			}),
		)
	if (params.verdict === undefined && isJudging({ station }) && !failing)
		faults.push(
			fillMessage({
				template: STATION_FAULTS.judgingNoWord,
				values: { station, words, again: againLine() },
			}),
		)
	if (verdict !== undefined && failing && !isAgainWord({ verdict }))
		faults.push(
			fillMessage({
				template: STATION_FAULTS.failedRunWord,
				values: { verdict, exit: String(exit) },
			}),
		)
	return faults
}
