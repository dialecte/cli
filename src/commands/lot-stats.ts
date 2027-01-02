/**
 * `dialecte lot stats [--days <n>] [--json]` (OB3a-1): what the landed lots of the window used, over every store.
 * Reads files only, writes nothing, starts no process.
 */
import { lotUsageLine } from '../lib/command-map/render-help.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import {
	DEFAULT_STATS_DAYS,
	STATS_DAYS_RANGE,
	STATS_FLAGS,
	STATS_USAGE_TEXTS,
	STATS_VALUE_OPTIONS,
	WHOLE_NUMBER_PATTERN,
} from '../lib/stats/lot-stats.constants.ts'
import { readLotStats } from '../lib/stats/read-lot-stats.ts'
import { renderLotStats } from '../lib/stats/render-lot-stats.ts'
import { lotUsageExit } from '../lib/store/lot-exits.ts'
import { LOT_JSON_SCHEMA } from '../lib/store/store.constants.ts'

import type { LotExitUsage } from '../factory/json-schema/generated/lot-exit.schema.generated.ts'
import type { LotStats as LotStatsJson } from '../factory/json-schema/generated/lot-stats.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { LotStatsRequest } from './lot-stats.types.ts'

/** The statistics as text or `--json`, exit 0 whatever landed; exit 2 with the usage for words it does not take. */
export function lotStats(params: {
	cwd: string
	/** The words after the verb. */
	argv: string[]
	now?: Date
}): CommandResult {
	const request = requestOf({ argv: params.argv })
	if (typeof request === 'string')
		return usageExit({ reason: request, json: params.argv.includes(JSON_FLAG) })
	const { days, json } = request
	const stats = readLotStats({ cwd: params.cwd, now: params.now ?? new Date(), days })
	return {
		exitCode: 0,
		output: json
			? jsonOf(stats satisfies LotStatsJson, 2)
			: textOf(renderLotStats({ stats, days })),
	}
}

/** The usage exit of `lot`, its JSON `error` the whole reason: a refused word is held as written, line breaks too. */
function usageExit(params: { reason: string; json: boolean }): CommandResult {
	const exit = lotUsageExit(params)
	if (!params.json) return exit
	const document: LotExitUsage = {
		schema: LOT_JSON_SCHEMA,
		error: params.reason,
		usage: lotUsageLine(),
		next: null,
	}
	return { ...exit, output: jsonOf(document, 2) }
}

/** The window and the form the words ask for, or why they are refused. */
function requestOf(params: { argv: readonly string[] }): LotStatsRequest | string {
	const read = readArguments({
		argv: params.argv,
		valueOptions: STATS_VALUE_OPTIONS,
		flags: STATS_FLAGS,
	})
	if (typeof read === 'string') return read
	if (read.words.length > 0)
		return fillMessage({
			template: STATS_USAGE_TEXTS.word,
			values: { words: read.words.join(' ') },
		})
	const json = read.flags.has('json')
	const value = read.values.get('days')
	if (value === undefined) return { days: DEFAULT_STATS_DAYS, json }
	const days = Number(value)
	const { min, max } = STATS_DAYS_RANGE
	if (!WHOLE_NUMBER_PATTERN.test(value) || days < min || days > max)
		return fillMessage({
			template: STATS_USAGE_TEXTS.days,
			values: { min: String(min), max: String(max), value },
		})
	return { days, json }
}
