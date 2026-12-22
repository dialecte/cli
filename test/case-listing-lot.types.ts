/** What a refused accept must leave as it found it: the lot file and the store's accepts, as text. */
export type AcceptState = {
	lotFile: string | undefined
	accepts: string | undefined
}

/** The lot of a red case whose file stops loading: in two projects, or in one. */
export type RedInBrokenFileParams = { twoProjects: boolean }
