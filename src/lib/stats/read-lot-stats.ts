/**
 * The lots the statistics count (OB3a-1): the lots of every store of the store list and of the current folder whose
 * landed fact is live and dated within the window. Reads files only: no git, no child process, nothing written.
 */
import { basename, dirname, join } from 'node:path'

import { readStationRuns } from '../events/read-station-runs.ts'
import { walkStores } from '../health/walk-stores.ts'
import { readLiveLanded } from '../landing/landed-record.ts'
import { riskStandingOf } from '../risk/risk-records.ts'
import { MS_PER_DAY } from './lot-stats.constants.ts'
import { buildLotStats } from './lot-stats.ts'

import type { StationRunRow } from '../events/lot-report.types.ts'
import type { LotTokenTotal, StationTokenTotal } from '../events/token-totals.types.ts'
import type { LotStats, RiskClass, StatsLot } from './lot-stats.types.ts'

/** The statistics of the lots landed in the last `days` days before `now`, a lot landed at the first instant included. */
export function readLotStats(params: { cwd: string; now: Date; days: number }): LotStats {
	const from = new Date(params.now.getTime() - params.days * MS_PER_DAY)
	const walk = walkStores({ cwd: params.cwd })
	const reads = walk.flatMap((walked) => {
		if (!('lotNames' in walked)) return []
		const { store, lotNames } = walked
		return lotNames.map((lot) => readLot({ store, lot, from: from.getTime() }))
	})
	const lots = reads.flatMap((read) => (read.lot === undefined ? [] : [read.lot])).sort(byLanding)
	return buildLotStats({
		from: from.toISOString(),
		to: params.now.toISOString(),
		lots,
		damaged: reads.filter((read) => read.damaged).length,
		unlisted: walk.flatMap((walked) => ('lotNames' in walked ? [] : [walked.store])),
	})
}

/**
 * One lot folder: counted when its live landed fact is dated `from` or later; `damaged`, and left out, when that fact,
 * its own commits or its events file cannot be read.
 */
function readLot(params: { store: string; lot: string; from: number }): {
	lot?: StatsLot
	damaged: boolean
} {
	try {
		return readRecords(params)
	} catch {
		// one damaged lot must not refuse the statistics of every other
		return { damaged: true }
	}
}

/** The lot as its records hold it; throws when one cannot be read. */
function readRecords(params: { store: string; lot: string; from: number }): {
	lot?: StatsLot
	damaged: boolean
} {
	const { store, lot } = params
	const lotFolder = join(store, lot)
	// the landed fact first: the rest is read only for a lot that counts
	const fact = readLiveLanded({ lotFolder })
	if (fact === undefined || 'stale' in fact) return { damaged: false }
	if ('damage' in fact) return { damaged: true }
	if (Date.parse(fact.at) < params.from) return { damaged: false }
	const { summary, damaged: skippedLines } = readStationRuns({ lotFolder })
	return {
		damaged: false,
		lot: {
			lot,
			repository: repositoryOf({ store }),
			landedAt: fact.at,
			riskClass: riskClassOf({ lotFolder }),
			runs: summary.runs.map((run) => boundedRun({ run, skippedLines })),
			tokens: boundedLotTotal({ total: summary.tokens.total, skippedLines }),
			costIndex: boundedLotTotal({ total: summary.costIndex, skippedLines }),
			money: summary.money,
			skippedLines,
		},
	}
}

/** A lot's total, never exact when event lines were skipped: what they held is not in it. */
function boundedLotTotal(params: { total: LotTokenTotal; skippedLines: number }): LotTokenTotal {
	const { total, skippedLines } = params
	if (skippedLines === 0) return total
	return { ...total, exact: false, notExact: total.stations }
}

/** A run of a lot with skipped event lines: what it reported reads as a lower bound. */
function boundedRun(params: { run: StationRunRow; skippedLines: number }): StationRunRow {
	const { run, skippedLines } = params
	if (skippedLines === 0) return run
	return {
		...run,
		tokens: boundedTotal({ total: run.tokens }),
		costIndex: boundedTotal({ total: run.costIndex }),
	}
}

/** An exact total as a lower bound; an unknown one stays unknown. */
function boundedTotal(params: { total: StationTokenTotal }): StationTokenTotal {
	const { total } = params
	return total.exactness === 'exact' ? { ...total, exactness: 'atLeast' } : total
}

/** The folder name of the repository of a store: `<repository>/<git folder>/<store>`. */
function repositoryOf(params: { store: string }): string {
	return basename(dirname(dirname(params.store)))
}

/** The class the lot's records hold; `null` when none, or when its records cannot be trusted. */
function riskClassOf(params: { lotFolder: string }): RiskClass | null {
	try {
		return riskStandingOf({ folder: params.lotFolder }).comparedClass ?? null
	} catch {
		// one damaged lot must not refuse the statistics of every other
		return null
	}
}

/** By the time landed, then by name. */
function byLanding(first: StatsLot, second: StatsLot): number {
	const apart = Date.parse(first.landedAt) - Date.parse(second.landedAt)
	return apart !== 0 ? apart : first.lot.localeCompare(second.lot)
}
