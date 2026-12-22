/** What an event of a session fixture carries beside its place in time. */
export type SessionEventParams = { second: number; kind: string } & Record<string, unknown>

/** A station run's position, verdict and exit as an event may carry them. */
export type SessionStationFields = {
	second: number
	run: string
	station: string
	step?: number
	round?: number
}

/** The end of a station run: the fields it adds to a start's. */
export type SessionEndParams = SessionStationFields & {
	verdict?: string
	exit?: number
	tokens?: Record<string, number>
	hostEvent?: string
}
