/** One station event whose check against the last station end could not be made (the card's `not checked` row). */
export type UncheckedStation = {
	station: string
	phase: 'start' | 'end'
	run: string
	/** Why, as the station call printed it. */
	reason: string
}
