/** References between repositories: the rule of a writer and a judge, and the word a writer stores. */
import { isRecord } from '../is-record.ts'
import { fieldTextOf, markedValuesOf } from './marked-values.ts'
import { REFUSAL_WHYS } from './records.constants.ts'

import type { CrossingReference, RecordFault, ReferenceFaultsParams } from './records.types.ts'

/**
 * The references a repository not declared private may not hold: a target not known public. The declaration read
 * now wins over the stored word; with neither, the target counts as private.
 */
export function referenceFaultsOf(params: ReferenceFaultsParams): RecordFault[] {
	const { repositories } = params
	if (repositories.own === 'private') return []
	return crossingsOf(params).flatMap(function ruleFault({ field, repository, word }) {
		const target = repositories.visibilityOf(repository) ?? word
		return target === 'public' ? [] : [{ field, why: REFUSAL_WHYS.reference }]
	})
}

/** The stored words that are not what the target declares, `private` when it is not known: for a writer only. */
export function declaredWordFaultsOf(params: ReferenceFaultsParams): RecordFault[] {
	const { repositories } = params
	return crossingsOf(params).flatMap(function wordFault({ field, repository, word }) {
		const declared = repositories.visibilityOf(repository) ?? 'private'
		if (word === undefined || word === declared) return []
		return [{ field: `${field}Visibility`, why: REFUSAL_WHYS.declaredWord }]
	})
}

/** The references of a record that name a repository, by the field of that name. */
function crossingsOf(params: ReferenceFaultsParams): CrossingReference[] {
	const { record, schema } = params
	return markedValuesOf({ record, schema, def: 'reference' }).flatMap(function crossing({
		path,
		value,
	}): CrossingReference[] {
		if (!isRecord(value) || typeof value.repository !== 'string') return []
		const field = fieldTextOf([...path, 'repository'])
		return [{ field, repository: value.repository, word: value.repositoryVisibility }]
	})
}
