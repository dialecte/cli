import { MODEL_WORD_BOUNDARY, SERVED_NAME_SEPARATOR } from './served-model.constants.ts'

import type { ServedWord } from './served-model.types.ts'

/** `served` as the end recorded it: one name, or several joined by `+`. */
export function servedWordOf(params: { set: string | null; served: string | null }): ServedWord {
	const set = params.set?.toLowerCase()
	const names = (params.served?.toLowerCase().split(SERVED_NAME_SEPARATOR) ?? []).filter(Boolean)
	if (!set || names.length === 0) return 'unknown'
	const matching = names.filter((served) => isSetModel({ set, served })).length
	if (matching === names.length) return 'asked'
	return matching === 0 ? 'other' : 'mixed'
}

/** Equal, or a set name of one word that is one of the served name's words; both in lower case. */
function isSetModel(params: { set: string; served: string }): boolean {
	return (
		params.served === params.set || params.served.split(MODEL_WORD_BOUNDARY).includes(params.set)
	)
}
