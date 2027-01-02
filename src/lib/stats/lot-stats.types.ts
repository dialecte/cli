import type { StationRunRow } from '../events/lot-report.types.ts'
import type { ServedWord } from '../events/served-model.types.ts'
import type { LotTokenTotal, MoneySum, StationTokenTotal } from '../events/token-totals.types.ts'
import type { ModelTierName } from '../models/model-tiers.types.ts'
import type { RiskStanding } from '../risk/risk.types.ts'

/** A lot's risk class. */
export type RiskClass = NonNullable<RiskStanding['comparedClass']>

/** One landed lot as the statistics take it. */
export type StatsLot = {
	lot: string
	/** The folder name of the repository whose store holds it. */
	repository: string
	landedAt: string
	riskClass: RiskClass | null
	runs: readonly StationRunRow[]
	tokens: LotTokenTotal
	costIndex: LotTokenTotal
	money: readonly MoneySum[]
	/** The unreadable event lines of the lot: when above 0, its figures are lower bounds. */
	skippedLines: number
}

/** Over the exact lots alone; `median` null when there is none. */
export type StatsSpread = {
	median: number | null
	lowest: number | null
	highest: number | null
	exact: number
	lowerBound: number
	unknown: number
}

export type StatsClassRow = {
	riskClass: RiskClass | 'unknown'
	lots: number
	tokens: StatsSpread
	costIndex: StatsSpread
}

export type StatsStationRow = {
	station: string
	runs: number
	tokens: StationTokenTotal
	costIndex: StationTokenTotal
	seconds: number | null
	/** The runs with no time: when above 0, `seconds` is a lower bound. */
	untimed: number
	/** The unreadable event lines of the lots with a run here: when above 0, the sums are lower bounds. */
	skippedLines: number
}

export type StatsTierRow = {
	/** `unknown`: no tier, or a name that is no tier. */
	tier: ModelTierName | 'unknown'
	runs: number
	served: Record<ServedWord, number>
	tokens: StationTokenTotal
	costIndex: StationTokenTotal
	/** The unreadable event lines of the lots with a run here: when above 0, the sums are lower bounds. */
	skippedLines: number
}

export type StatsMoneyRow = MoneySum & {
	/** The unreadable event lines of the lots summed here: when above 0, `amount` is a lower bound. */
	skippedLines: number
}

export type LotStats = {
	schema: 1
	from: string
	to: string
	lots: Omit<StatsLot, 'runs'>[]
	byClass: StatsClassRow[]
	byStation: StatsStationRow[]
	byTier: StatsTierRow[]
	money: StatsMoneyRow[]
	/** The lots left out: their landed fact, own commits or events file cannot be read. */
	damaged: number
	/** The stores that cannot be listed: their lots are in no figure. */
	unlisted: string[]
	costWeights: Readonly<Record<ModelTierName, number>>
}

/** A labelled line of the text, before its label is padded. */
export type StatsTextRow = { label: string; value: string }
