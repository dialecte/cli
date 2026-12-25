/** What the lot's judging-station ends say about who ran them (the card's `reviews` row). */
export type StationReviews = {
	/** The own-word and again-word ends of the judging stations. */
	ends: number
	/** Ends carrying `runner`: run by the runner. */
	byRunner: number
	/** Own-word ends without `runner` and with no stamped line before them: neutral (an again-word end is a re-roll, never counted here). */
	byHandBeforeRule: number
	/** Ends whose word runs the station again (`failed`, `limit`), run by the runner or by hand. */
	rerolls: number
}
