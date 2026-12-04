import {
	PLACE_PHRASES,
	PLACES_NOTE_PREFIX,
	PLACES_NOTE_SEPARATORS,
	VERB_PLACES_COLUMNS,
	VERB_PLACES_HEADING,
} from './verb-places-section.constants.ts'

import type { VerbPlace, VerbPlaceRow } from '../cli-floor/verb-places.types.ts'

/** The "Where each verb runs" section of the lot page: its heading and one table row per verb form of `rows`. */
export function renderVerbPlacesSection(params: { rows: readonly VerbPlaceRow[] }): string {
	return [
		VERB_PLACES_HEADING,
		'',
		...VERB_PLACES_COLUMNS,
		...params.rows.map((row) => `| \`lot ${wordsOf({ row })}\` | ${PLACE_PHRASES[row.place]} |`),
	].join('\n')
}

/**
 * The note of the lot help that names where every verb runs: a segment per verb, a clause per place it runs in
 * (the forms that run there before the place when the verb has several places), from the rows of the table.
 */
export function placesNoteOf(params: { rows: readonly VerbPlaceRow[] }): string {
	const verbs = [...new Set(params.rows.map((row) => row.verb))]
	const segments = verbs.map((verb) => {
		const rows = params.rows.filter((row) => row.verb === verb)
		const places = [...new Set(rows.map((row) => row.place))]
		const clauses = places.map((place) => clauseOf({ place, rows, several: places.length > 1 }))
		return `${verb}: ${clauses.join(PLACES_NOTE_SEPARATORS.clauses)}`
	})
	return `${PLACES_NOTE_PREFIX}${segments.join(PLACES_NOTE_SEPARATORS.segments)}`
}

/** One clause of a verb's segment: the place's phrase, with the forms of the rows that run there when there are several places. */
function clauseOf(params: {
	place: VerbPlace
	rows: readonly VerbPlaceRow[]
	several: boolean
}): string {
	const forms = params.rows
		.filter((row) => row.place === params.place)
		.flatMap((row) => row.form ?? [])
	const phrase = PLACE_PHRASES[params.place]
	return params.several && forms.length > 0
		? `${forms.join(PLACES_NOTE_SEPARATORS.forms)} ${phrase}`
		: phrase
}

/** The words after `lot` a row is listed by: its verb, then its form when it has one. */
function wordsOf(params: { row: VerbPlaceRow }): string {
	const { row } = params
	return row.form === undefined ? row.verb : `${row.verb} ${row.form}`
}
