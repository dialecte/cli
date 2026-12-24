// Generated from station-skip.schema.json by npm run schema:generate. Do not edit.

/** A line of station-skips.jsonl */
export type StationSkip = StationSkipStepSkip | StationSkipRoundSkip

export type StationSkipRoundSkip = {
	schema: 1
	at: string
	station: 'reviewer'
	round: number
	by: string
	reason: string
}

export type StationSkipStepSkip = {
	schema: 1
	at: string
	station: 'test-reviewer'
	step: number
	by: string
	reason: string
}
