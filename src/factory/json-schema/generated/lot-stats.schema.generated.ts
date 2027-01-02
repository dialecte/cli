// Generated from lot-stats.schema.json by npm run schema:generate. Do not edit.

/** The answer of lot stats --json */
export type LotStats = {
	schema: 1
	from: string
	to: string
	lots: readonly LotStatsLot[]
	byClass: readonly LotStatsClassRow[]
	byStation: readonly LotStatsStationRow[]
	byTier: readonly LotStatsTierRow[]
	money: readonly LotStatsMoney[]
	/** The lots whose records do not read: such a lot is counted here and is not among lots. */
	damaged: number
	/** The stores that cannot be listed: their lots are in no figure. */
	unlisted: readonly string[]
	costWeights: LotStatsCostWeights
}

export type LotStatsClassRow = {
	riskClass: 'light' | 'medium' | 'high' | 'unknown'
	lots: LotStatsCount
	tokens: LotStatsSpread
	costIndex: LotStatsSpread
}

/** The weight per tier the cost indexes were computed with. */
export type LotStatsCostWeights = {
	fast: number
	standard: number
	strong: number
	frontier: number
}

export type LotStatsCount = number

export type LotStatsFigure = number | null

/** One landed lot of the window and what its station runs used. */
export type LotStatsLot = {
	lot: string
	repository: string
	landedAt: string
	riskClass: 'light' | 'medium' | 'high' | null
	tokens: LotStatsLotTotal
	costIndex: LotStatsLotTotal
	money: readonly LotStatsMoney[]
}

export type LotStatsLotTotal = {
	value: LotStatsFigure
	exact: boolean
	notExact: LotStatsCount
	stations: LotStatsCount
}

export type LotStatsMoney = {
	currency: string
	amount: number
	unknownStations?: LotStatsCount
}

/** How many runs were served under each word. */
export type LotStatsServed = {
	asked: LotStatsCount
	mixed: LotStatsCount
	other: LotStatsCount
	unknown: LotStatsCount
}

/** Over the exact lots alone, the lower bounds and unknowns counted beside them. */
export type LotStatsSpread = {
	median: LotStatsFigure
	lowest: LotStatsFigure
	highest: LotStatsFigure
	exact: LotStatsCount
	lowerBound: LotStatsCount
	unknown: LotStatsCount
}

export type LotStatsStationRow = {
	station: string
	runs: LotStatsCount
	tokens: LotStatsTotal
	costIndex: LotStatsTotal
	seconds: LotStatsFigure
	/** The runs with no time: when above 0, seconds is a lower bound. */
	untimed: number
}

export type LotStatsTierRow = {
	tier: 'fast' | 'standard' | 'strong' | 'frontier' | 'unknown'
	runs: LotStatsCount
	served: LotStatsServed
	tokens: LotStatsTotal
	costIndex: LotStatsTotal
}

export type LotStatsTotal = {
	value: LotStatsFigure
	exactness: 'exact' | 'atLeast' | 'unknown'
}
