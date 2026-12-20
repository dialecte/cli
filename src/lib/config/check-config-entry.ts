import {
	CONFIG_LAYER_FILE_LABELS,
	CONFIG_REPOS_KEY,
	CONFIG_SOURCE_FILE_LABELS,
	LOCAL_REPOS_PROBLEM,
} from './config.constants.ts'
import { sourcesOf } from './sources-of.ts'

import type { ConfigEntry, ConfigKeySpec, ConfigClass, ConfigSourceKind } from './config.types.ts'

/** Why every reader refuses an entry (wrong class, not allowed in this source, bad value), undefined when it holds. */
function refusalOf(params: {
	entry: ConfigEntry
	spec: ConfigKeySpec
	layer: ConfigClass
	source: ConfigSourceKind
}): string | undefined {
	const { entry, spec, source } = params
	if (spec.layer !== params.layer)
		return `'${entry.key}' is a ${spec.layer} setting: it belongs in ${CONFIG_LAYER_FILE_LABELS[spec.layer]}, not in ${CONFIG_SOURCE_FILE_LABELS[source]}`
	if (!sourcesOf(spec).includes(source)) {
		if (source === 'repo')
			return `'${entry.key}' cannot be set per repository: set it at the top level of ${CONFIG_LAYER_FILE_LABELS.personal}`
		return `'${entry.key}' cannot be set in ${CONFIG_SOURCE_FILE_LABELS[source]}: set it in ${CONFIG_LAYER_FILE_LABELS.personal}`
	}
	const problem = spec.problemOf(entry.value)
	return problem === undefined ? undefined : `'${entry.key}' ${problem}`
}

/**
 * The verdict on one entry of a file of class `layer`, read as `source` (D6, D11, D12): `refused` with its problem
 * (every reader refuses it), `unknown` (a key the registry does not hold: `check` reports it, readers ignore it) or
 * `accepted`.
 */
export function checkConfigEntry(params: {
	entry: ConfigEntry
	layer: ConfigClass
	source: ConfigSourceKind
	keys: readonly ConfigKeySpec[]
}): { verdict: 'accepted' } | { verdict: 'refused' | 'unknown'; problem: string } {
	const { entry, layer } = params
	const spec = params.keys.find((candidate) => candidate.key === entry.key)
	if (spec !== undefined) {
		const problem = refusalOf({ entry, spec, layer, source: params.source })
		return problem === undefined ? { verdict: 'accepted' } : { verdict: 'refused', problem }
	}
	if (params.source === 'local' && entry.key === CONFIG_REPOS_KEY)
		return { verdict: 'refused', problem: LOCAL_REPOS_PROBLEM }
	if (layer === 'project' && entry.key === CONFIG_REPOS_KEY)
		return {
			verdict: 'refused',
			problem: `'repos' holds personal overrides: it belongs in ${CONFIG_LAYER_FILE_LABELS.personal}, never in a committed file`,
		}
	return { verdict: 'unknown', problem: `'${entry.key}' is not a ${layer} setting (unknown key)` }
}
