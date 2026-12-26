import { isRecord } from '../factory/is-record.ts'
import { stationRefusalOf } from '../factory/runner/station/station-refusal.ts'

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

/** What `lotStation --json` answered, as a station call's answer: the run of a recorded event, or the lines of a refusal. */
export function stationAnswerOf(params: { result: CommandResult }): StationCallAnswer {
	const { result } = params
	if (result.exitCode !== 0) {
		return { exitCode: result.exitCode, lines: refusalLinesOf({ result }) }
	}
	const answer = parsedOf({ text: result.output })
	const run = isRecord(answer) && typeof answer.run === 'string' ? answer.run : undefined
	return { exitCode: 0, ...(run !== undefined && { run }), lines: [] }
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
