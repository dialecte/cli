import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { LINE_FEED } from '../lib/print/print.constants.ts'
import { escapeControlCharacters, jsonOf, textOf } from '../lib/print/print.ts'
import { RUNNER_LINES } from './runner.constants.ts'

import type { RunnerRefusal } from '../factory/json-schema/generated/runner.schema.generated.ts'
import type { StationRunRefusal } from '../factory/runner/station/station-run.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

/** A station as a line names it: `<lot> <station>[ step k| round r]`. */
export function subjectOf(params: {
	lot: string
	station: string
	step: number | null
	round: number | null
}): string {
	const { lot, station, step, round } = params
	const position =
		step !== null
			? fillMessage({ template: RUNNER_LINES.step, values: { step: String(step) } })
			: round !== null
				? fillMessage({ template: RUNNER_LINES.round, values: { round: String(round) } })
				: ''
	return fillMessage({ template: RUNNER_LINES.subject, values: { lot, station, position } })
}

/** A character as JSON text writes it by its code, when a terminal line would have to escape it. */
function jsonCharacterOf(character: string): string {
	if (escapeControlCharacters({ text: character }) === character) return character
	return `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
}

/**
 * `value` as the lines of its JSON, each safe to give to `deps.out`: a character the print boundary would rewrite is
 * written as a JSON escape, so the boundary changes nothing and what is printed stays JSON.
 */
export function printSafeJsonOf(params: { value: unknown; indent?: number }): string[] {
	return jsonOf(params.value, params.indent)
		.split(LINE_FEED)
		.map((line) => Array.from(line, jsonCharacterOf).join(''))
}

/** A refusal as a result: its line after `runner: refused: `, or its `--json` object; exit 2. */
export function refusedOf(params: { refusal: StationRunRefusal; json: boolean }): CommandResult {
	const { refusal, line } = params.refusal
	if (params.json) {
		const object: RunnerRefusal = { schema: 1, kind: 'refusal', refusal, line }
		return { exitCode: 2, output: jsonOf(object, 2) }
	}
	return {
		exitCode: 2,
		output: textOf([fillMessage({ template: RUNNER_LINES.refused, values: { line } })]),
	}
}
