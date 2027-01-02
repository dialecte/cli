import { TIER_NAMES } from '../models/model-tiers.constants.ts'

import type { ServedWord } from '../events/served-model.types.ts'
import type { StatsClassRow, StatsTierRow } from './lot-stats.types.ts'

/** The order the class rows print in. */
export const STATS_CLASS_ORDER: readonly StatsClassRow['riskClass'][] = [
	'high',
	'medium',
	'light',
	'unknown',
]

/** The order the tier rows print in. */
export const STATS_TIER_ORDER: readonly StatsTierRow['tier'][] = [...TIER_NAMES, 'unknown']

/** The served counts of no run. */
export const NO_SERVED_RUNS: Readonly<Record<ServedWord, number>> = {
	asked: 0,
	mixed: 0,
	other: 0,
	unknown: 0,
}

/** Milliseconds in a day. */
export const MS_PER_DAY = 86_400_000

/** The window of `lot stats` when `--days` is left out. */
export const DEFAULT_STATS_DAYS = 30

/** The fewest and the most days `--days` takes. */
export const STATS_DAYS_RANGE = { min: 1, max: 3650 } as const

/** A whole number as `--days` takes it. */
export const WHOLE_NUMBER_PATTERN = /^\d+$/

/** The option of `lot stats` followed by a value, without the dashes. */
export const STATS_VALUE_OPTIONS: readonly string[] = ['days']

/** The flags of `lot stats`, without the dashes. */
export const STATS_FLAGS: readonly string[] = ['json']

/** Why `lot stats` refuses its words. */
export const STATS_USAGE_TEXTS = {
	days: 'lot stats --days takes a whole number from {min} to {max}, not {value}',
	word: 'lot stats takes no id or word, not {words}',
} as const

/** The lines of `lot stats`. */
export const STATS_LINES = {
	header: '{lots} landed since {date} · {repositories}',
	nothing: 'no lot landed in the last {days}',
	damagedOne: "1 lot's records do not read: it is not counted",
	damagedMany: "{count} lots' records do not read: they are not counted",
	unlisted: '{path} cannot be listed: its lots are not counted',
	last: 'station runs only: a session outside a station is not counted',
} as const

/** The labels of the rows that are no class, station or tier. */
export const STATS_LABELS = { money: 'money', damaged: 'damaged', unlisted: 'unlisted' } as const

/** The narrowest label column, and the spaces after the longest label. */
export const STATS_LABEL = { minimum: 10, gap: 2 } as const

/** What separates the parts of a line. */
export const STATS_PART_SEPARATOR = ' · '

/** What separates the items of a list. */
export const STATS_ITEM_SEPARATOR = ', '

/** The words of a spread and of a runs row. */
export const STATS_WORDS = {
	tokens: 'tokens',
	index: 'index',
	median: 'median',
	exact: 'exact',
	lowerBound: 'lower bound',
	time: 'time',
	reportedNone: 'runs reported none',
} as const

/** How a tier row counts each served word, in the print order. */
export const STATS_SERVED_TEXTS: readonly { word: ServedWord; text: string }[] = [
	{ word: 'asked', text: 'as asked' },
	{ word: 'mixed', text: 'mixed' },
	{ word: 'other', text: 'by another model' },
	{ word: 'unknown', text: 'unknown' },
]

/** The seconds in a minute and the minutes in an hour. */
export const SECONDS_PER_MINUTE = 60
export const MINUTES_PER_HOUR = 60
