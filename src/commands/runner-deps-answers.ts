import { isRecord } from '../factory/is-record.ts'
import { stationRefusalOf } from '../factory/runner/station/station-refusal.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { STATION_VERB } from '../lib/review-rounds/review-rounds.constants.ts'
import { STATION_CHECK_LINES } from '../lib/store/station-check.constants.ts'

import type { Prime } from '../factory/json-schema/generated/prime.schema.generated.ts'
import type {
	StationCallAnswer,
	StationRunRefusal,
} from '../factory/runner/station/station-run.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

/** `text` parsed as JSON, or undefined when it is not JSON. */
function parsedOf(params: { text: string }): unknown {
	try {
		return JSON.parse(params.text)
	} catch {
		return undefined
	}
}

/** The lines a refused call says: the `error` of its `--json` answer, else its printed text as it is. */
function refusalLinesOf(params: { result: CommandResult }): readonly string[] {
	const { result } = params
	const answer = parsedOf({ text: result.output })
	if (isRecord(answer) && typeof answer.error === 'string') return [answer.error]
	return result.output === '' ? [] : [result.output]
}

/** The `!` line of a recorded call whose answer says what went unchecked, as the verb's printed answer words it. */
function uncheckedLinesOf(params: {
	answer: unknown
	words: readonly string[]
}): readonly string[] {
	const { answer, words } = params
	if (!isRecord(answer) || typeof answer.unchecked !== 'string') return []
	const template =
		words[1] === 'start' ? STATION_CHECK_LINES.uncheckedTree : STATION_CHECK_LINES.uncheckedEnd
	return [fillMessage({ template, values: { verb: STATION_VERB, reason: answer.unchecked } })]
}

/**
 * What `lotStation --json` answered to the call of `words`, as a station call's answer: the run of a recorded event and
 * the line of what it left unchecked, or the lines of a refusal.
 */
export function stationAnswerOf(params: {
	result: CommandResult
	words: readonly string[]
}): StationCallAnswer {
	const { result, words } = params
	if (result.exitCode !== 0) {
		return { exitCode: result.exitCode, lines: refusalLinesOf({ result }) }
	}
	const answer = parsedOf({ text: result.output })
	const run = isRecord(answer) && typeof answer.run === 'string' ? answer.run : undefined
	const lines = uncheckedLinesOf({ answer, words })
	return { exitCode: 0, ...(run !== undefined && { run }), lines }
}

/** What `lotPrime --json` answered, as the prime, or the refusal that names the lines it gave instead. */
export function primeAnswerOf(params: {
	lot: string
	result: CommandResult
}): Prime | StationRunRefusal {
	const { lot, result } = params
	const answer = parsedOf({ text: result.output })
	if (
		result.exitCode === 0 &&
		isRecord(answer) &&
		typeof answer.lot === 'string' &&
		isRecord(answer.files)
	) {
		return answer as Prime
	}
	return stationRefusalOf({
		refusal: 'prime-unreadable',
		values: { lot, lines: refusalLinesOf({ result }).join('; ') },
	})
}
