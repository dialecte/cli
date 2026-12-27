import {
	COMMAND_LIST_OPENING,
	COMMAND_LIST_REST,
	COMMAND_REVISION_NOTE,
	COMMAND_RULES,
	STATION_COMMAND_RULES,
} from './command-rules.constants.ts'

import type { RunnableStation } from './station-run.types.ts'

/** The prompt lines that name a station's commands. */
export function commandListLinesOf(params: { station: RunnableStation }): readonly string[] {
	const listed = STATION_COMMAND_RULES[params.station]
	const rules = COMMAND_RULES.filter((rule) => listed.includes(rule.id))
	const spellings = rules.map((rule) => rule.spelling).join('; ')
	const list = `${COMMAND_LIST_OPENING}${spellings}.`
	const readsRevisions = rules.some(function takesRevisions(rule) {
		return rule.operands.before.kind === 'revision'
	})

	return [readsRevisions ? `${list} ${COMMAND_REVISION_NOTE}` : list, COMMAND_LIST_REST]
}
