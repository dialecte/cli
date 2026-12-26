/** Where a named object is looked for; a `null` folder leaves it unjudged. */
export type ObjectFolders = {
	lotFolder: string | null
	/** The folder git runs in. */
	root: string | null
}

/** What a failed object read is judged from. */
export type ObjectRouteParams = ObjectFolders & {
	/** git's words, as the failed read gave them. */
	problem: string
}

export type UnreadRefusalParams = ObjectRouteParams & {
	head: string
	route: string
}

/** What the refusal of a station start or end over a failed read is made of. */
export type UnreadStationLinesParams = ObjectRouteParams & {
	station: string
	lot: string
}
