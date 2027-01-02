/** The text of `lot stats` (OB3a-1): a header, a row per class, station and tier, the money, what is not counted. */
import { counted } from '../counted.ts'
import { AT_LEAST_PREFIX, UNKNOWN_TEXT } from '../events/format-tokens.constants.ts'
import { formatTokens, formatTokenTotal } from '../events/format-tokens.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	MINUTES_PER_HOUR,
	SECONDS_PER_MINUTE,
	STATS_ITEM_SEPARATOR,
	STATS_LABEL,
	STATS_LABELS,
	STATS_LINES,
	STATS_PART_SEPARATOR,
	STATS_SERVED_TEXTS,
	STATS_WORDS,
} from './lot-stats.constants.ts'

import type {
	LotStats,
	StatsMoneyRow,
	StatsSpread,
	StatsStationRow,
	StatsTextRow,
	StatsTierRow,
} from './lot-stats.types.ts'

/** The lines of the statistics of a window of `days` days, the last one always what a station run leaves out. */
export function renderLotStats(params: { stats: LotStats; days: number }): string[] {
	const { stats, days } = params
	const empty = stats.lots.length === 0
	const head = empty
		? fillMessage({
				template: STATS_LINES.nothing,
				values: { days: counted({ count: days, noun: 'day' }) },
			})
		: headerOf({ stats })
	const rows = [
		...(empty ? [] : countedRows({ stats })),
		...damagedRows({ damaged: stats.damaged }),
		...unlistedRows({ unlisted: stats.unlisted }),
	]
	return [head, ...padded({ rows }), STATS_LINES.last]
}

/** `<n> lots landed since <date> · <repository> <n>, ...`, the repository with the most lots first. */
function headerOf(params: { stats: LotStats }): string {
	const { lots, from } = params.stats
	const byRepository = new Map<string, number>()
	for (const { repository } of lots)
		byRepository.set(repository, (byRepository.get(repository) ?? 0) + 1)
	const repositories = [...byRepository]
		.sort(([first, most], [second, fewest]) => fewest - most || first.localeCompare(second))
		.map(([repository, count]) => `${repository} ${count}`)
	return fillMessage({
		template: STATS_LINES.header,
		values: {
			lots: counted({ count: lots.length, noun: 'lot' }),
			date: from.slice(0, from.indexOf('T')),
			repositories: repositories.join(STATS_ITEM_SEPARATOR),
		},
	})
}

/** The rows of the counted lots: classes, stations, tiers, money. */
function countedRows(params: { stats: LotStats }): StatsTextRow[] {
	const { stats } = params
	return [
		...stats.byClass.map((row) => ({
			label: row.riskClass,
			value: [
				counted({ count: row.lots, noun: 'lot' }),
				spreadText({ name: STATS_WORDS.tokens, spread: row.tokens }),
				spreadText({ name: STATS_WORDS.index, spread: row.costIndex }),
			].join(STATS_PART_SEPARATOR),
		})),
		...stats.byStation.map(stationRowOf),
		...stats.byTier.map(tierRowOf),
		{ label: STATS_LABELS.money, value: moneyText({ stats }) },
	]
}

/** `tokens median 32M (1 exact, 1 lower bound)`, or `tokens unknown (...)` without an exact lot. */
function spreadText(params: { name: string; spread: StatsSpread }): string {
	const { name, spread } = params
	const { median, exact, lowerBound, unknown } = spread
	const figure = median === null ? UNKNOWN_TEXT : `${STATS_WORDS.median} ${formatTokens(median)}`
	const counts = [
		...(exact > 0 ? [`${exact} ${STATS_WORDS.exact}`] : []),
		...(lowerBound > 0 ? [counted({ count: lowerBound, noun: STATS_WORDS.lowerBound })] : []),
		...(unknown > 0 ? [`${unknown} ${UNKNOWN_TEXT}`] : []),
	]
	return `${name} ${figure} (${counts.join(STATS_ITEM_SEPARATOR)})`
}

/** A station: its runs, tokens, index and time. */
function stationRowOf(row: StatsStationRow): StatsTextRow {
	return {
		label: row.station,
		value: [
			counted({ count: row.runs, noun: 'run' }),
			`${STATS_WORDS.tokens} ${formatTokenTotal(row.tokens)}`,
			`${STATS_WORDS.index} ${formatTokenTotal(row.costIndex)}`,
			durationText(row),
		].join(STATS_PART_SEPARATOR),
	}
}

/** A tier: its runs with how they were served, tokens and index. */
function tierRowOf(row: StatsTierRow): StatsTextRow {
	const served = STATS_SERVED_TEXTS.filter(({ word }) => row.served[word] > 0).map(
		({ word, text }) => `${row.served[word]} ${text}`,
	)
	return {
		label: row.tier,
		value: [
			`${counted({ count: row.runs, noun: 'run' })} (${served.join(STATS_ITEM_SEPARATOR)})`,
			`${STATS_WORDS.tokens} ${formatTokenTotal(row.tokens)}`,
			`${STATS_WORDS.index} ${formatTokenTotal(row.costIndex)}`,
		].join(STATS_PART_SEPARATOR),
	}
}

/**
 * A time as `40s`, `4m`, `1h 5m`, `≥ ` before it when a run has none or event lines were skipped; `time unknown` when
 * no run has one.
 */
function durationText(params: {
	seconds: number | null
	untimed: number
	skippedLines: number
}): string {
	if (params.seconds === null) return `${STATS_WORDS.time} ${UNKNOWN_TEXT}`
	const time = timeText({ seconds: params.seconds })
	const bounded = params.untimed > 0 || params.skippedLines > 0
	return bounded ? `${AT_LEAST_PREFIX}${time}` : time
}

/** Seconds in the largest units that hold them. */
function timeText(params: { seconds: number }): string {
	const seconds = Math.floor(params.seconds)
	if (seconds < SECONDS_PER_MINUTE) return `${seconds}s`
	const minutes = Math.floor(seconds / SECONDS_PER_MINUTE)
	if (minutes < MINUTES_PER_HOUR) return `${minutes}m`
	return `${Math.floor(minutes / MINUTES_PER_HOUR)}h ${minutes % MINUTES_PER_HOUR}m`
}

/** `3.2 USD (6 of 8 runs reported none)`; `unknown` when no run reported any. */
function moneyText(params: { stats: LotStats }): string {
	const { money, byStation } = params.stats
	const [first] = money
	if (first === undefined) return UNKNOWN_TEXT
	const sums = money.map(moneySumText).join(STATS_ITEM_SEPARATOR)
	// every sum counts the same runs without money
	if (first.unknownStations === undefined) return sums
	const runs = byStation.reduce((total, row) => total + row.runs, 0)
	return `${sums} (${first.unknownStations} of ${runs} ${STATS_WORDS.reportedNone})`
}

/** `3.2 USD`, `≥ ` before it when event lines were skipped. */
function moneySumText(sum: StatsMoneyRow): string {
	const text = `${sum.amount} ${sum.currency}`
	return sum.skippedLines > 0 ? `${AT_LEAST_PREFIX}${text}` : text
}

/** The row saying how many lots were left out as unreadable; none when all read. */
function damagedRows(params: { damaged: number }): StatsTextRow[] {
	const { damaged } = params
	if (damaged === 0) return []
	const value =
		damaged === 1
			? STATS_LINES.damagedOne
			: fillMessage({ template: STATS_LINES.damagedMany, values: { count: String(damaged) } })
	return [{ label: STATS_LABELS.damaged, value }]
}

/** One row per store that cannot be listed. */
function unlistedRows(params: { unlisted: readonly string[] }): StatsTextRow[] {
	return params.unlisted.map((path) => ({
		label: STATS_LABELS.unlisted,
		value: fillMessage({ template: STATS_LINES.unlisted, values: { path } }),
	}))
}

/** Each row with its label padded to the widest one. */
function padded(params: { rows: readonly StatsTextRow[] }): string[] {
	const width = Math.max(
		STATS_LABEL.minimum,
		...params.rows.map((row) => row.label.length + STATS_LABEL.gap),
	)
	return params.rows.map((row) => `${row.label.padEnd(width)}${row.value}`)
}
