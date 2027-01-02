/**
 * What landed lots used, summed (OB3a-1): a spread per risk class over the exact lots, the runs by station and by tier,
 * the money. Pure: plain lots, no disk, no clock.
 */
import { TIER_WEIGHTS } from '../events/cost-index.constants.ts'
import { sumLotMoney, sumStationTotals } from '../events/token-totals.ts'
import { TIER_NAMES } from '../models/model-tiers.constants.ts'
import { NO_SERVED_RUNS, STATS_CLASS_ORDER, STATS_TIER_ORDER } from './lot-stats.constants.ts'

import type { StationRunRow } from '../events/lot-report.types.ts'
import type { ServedWord } from '../events/served-model.types.ts'
import type { LotTokenTotal } from '../events/token-totals.types.ts'
import type {
	LotStats,
	StatsClassRow,
	StatsLot,
	StatsMoneyRow,
	StatsSpread,
	StatsStationRow,
	StatsTierRow,
} from './lot-stats.types.ts'

/** The statistics of the lots landed between `from` and `to`; `damaged` and `unlisted` are carried as given. */
export function buildLotStats(params: {
	from: string
	to: string
	lots: readonly StatsLot[]
	damaged: number
	unlisted: readonly string[]
}): LotStats {
	const runs = params.lots.flatMap((lot) => lot.runs)
	return {
		schema: 1,
		from: params.from,
		to: params.to,
		lots: params.lots.map(({ runs: _runs, ...lot }) => lot),
		byClass: classRows({ lots: params.lots }),
		byStation: stationRows({ lots: params.lots, runs }),
		byTier: tierRows({ lots: params.lots, runs }),
		money: moneyRows({ lots: params.lots, runs }),
		damaged: params.damaged,
		unlisted: [...params.unlisted],
		costWeights: TIER_WEIGHTS,
	}
}

/** One row per risk class that holds a lot, in the print order. */
function classRows(params: { lots: readonly StatsLot[] }): StatsClassRow[] {
	const byClass = groupedBy({ items: params.lots, keyOf: (lot) => lot.riskClass ?? 'unknown' })
	return STATS_CLASS_ORDER.flatMap((riskClass) => {
		const lots = byClass.get(riskClass)
		if (lots === undefined) return []
		return [
			{
				riskClass,
				lots: lots.length,
				tokens: spreadOf({ totals: lots.map((lot) => lot.tokens) }),
				costIndex: spreadOf({ totals: lots.map((lot) => lot.costIndex) }),
			},
		]
	})
}

/** The spread of the exact totals, with the lower bounds and unknowns counted beside it. */
function spreadOf(params: { totals: readonly LotTokenTotal[] }): StatsSpread {
	const known = params.totals.filter((total) => total.value !== null)
	const values = known
		.filter((total) => total.exact)
		.map((total) => total.value as number)
		.sort((first, second) => first - second)
	return {
		median: medianOf({ sorted: values }),
		lowest: values[0] ?? null,
		highest: values.at(-1) ?? null,
		exact: values.length,
		lowerBound: known.length - values.length,
		unknown: params.totals.length - known.length,
	}
}

/** The middle value, or the mean of the two middle ones; `null` of none. */
function medianOf(params: { sorted: readonly number[] }): number | null {
	const { sorted } = params
	if (sorted.length === 0) return null
	const upper = Math.floor(sorted.length / 2)
	const lower = Math.ceil(sorted.length / 2) - 1
	return ((sorted[lower] as number) + (sorted[upper] as number)) / 2
}

/** One row per station, in the order of first appearance. */
function stationRows(params: {
	lots: readonly StatsLot[]
	runs: readonly StationRunRow[]
}): StatsStationRow[] {
	const byStation = groupedBy({ items: params.runs, keyOf: (run) => run.station })
	return [...byStation].map(([station, runs]) => ({
		station,
		runs: runs.length,
		tokens: sumStationTotals({ totals: runs.map((run) => run.tokens) }),
		costIndex: sumStationTotals({ totals: runs.map((run) => run.costIndex) }),
		seconds: secondsOf({ runs }),
		untimed: runs.filter((run) => run.time.seconds === null).length,
		skippedLines: skippedLinesOf({ lots: params.lots, reaches: (run) => run.station === station }),
	}))
}

/** The runs' seconds added; `null` when no run has any. */
function secondsOf(params: { runs: readonly StationRunRow[] }): number | null {
	const seconds = params.runs.map((run) => run.time.seconds).filter((value) => value !== null)
	if (seconds.length === 0) return null
	return seconds.reduce((sum, value) => sum + value, 0)
}

/** One row per tier that has a run, in the order of the tier names, `unknown` last. */
function tierRows(params: {
	lots: readonly StatsLot[]
	runs: readonly StationRunRow[]
}): StatsTierRow[] {
	const byTier = groupedBy({ items: params.runs, keyOf: tierOf })
	return STATS_TIER_ORDER.flatMap((tier) => {
		const runs = byTier.get(tier)
		if (runs === undefined) return []
		return [
			{
				tier,
				runs: runs.length,
				served: servedCounts({ runs }),
				tokens: sumStationTotals({ totals: runs.map((run) => run.tokens) }),
				costIndex: sumStationTotals({ totals: runs.map((run) => run.costIndex) }),
				skippedLines: skippedLinesOf({ lots: params.lots, reaches: (run) => tierOf(run) === tier }),
			},
		]
	})
}

/** The money sums, each with the skipped lines of the lots that reported its currency. */
function moneyRows(params: {
	lots: readonly StatsLot[]
	runs: readonly StationRunRow[]
}): StatsMoneyRow[] {
	return sumLotMoney({ money: params.runs.map((run) => run.money) }).map((sum) => ({
		...sum,
		skippedLines: skippedLinesOf({
			lots: params.lots,
			reaches: (run) => run.money?.currency === sum.currency,
		}),
	}))
}

/** The skipped lines of the lots with a run in a row, each lot's counted once. */
function skippedLinesOf(params: {
	lots: readonly StatsLot[]
	reaches: (run: StationRunRow) => boolean
}): number {
	return params.lots
		.filter((lot) => lot.runs.some(params.reaches))
		.reduce((sum, lot) => sum + lot.skippedLines, 0)
}

/** The run's tier when it is a tier name, else `unknown`. */
function tierOf(run: StationRunRow): StatsTierRow['tier'] {
	return TIER_NAMES.find((name) => name === run.tier) ?? 'unknown'
}

/** How many runs were served under each word. */
function servedCounts(params: { runs: readonly StationRunRow[] }): Record<ServedWord, number> {
	return params.runs.reduce<Record<ServedWord, number>>(
		(counts, run) => ({ ...counts, [run.served]: counts[run.served] + 1 }),
		NO_SERVED_RUNS,
	)
}

/** The items by key, keys in the order of first appearance. */
function groupedBy<Key, Item>(params: {
	items: readonly Item[]
	keyOf: (item: Item) => Key
}): Map<Key, Item[]> {
	const groups = new Map<Key, Item[]>()
	for (const item of params.items) {
		const key = params.keyOf(item)
		groups.set(key, [...(groups.get(key) ?? []), item])
	}
	return groups
}
