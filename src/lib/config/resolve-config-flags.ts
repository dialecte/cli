import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { CONFIG_KEYS } from './config-keys.constants.ts'
import {
	FLAG_NOT_ALLOWED_PROBLEM,
	FLAG_NOT_PERSONAL_PROBLEM,
	FLAG_NOT_READ_PROBLEM,
	FLAG_UNKNOWN_KEY_PROBLEM,
} from './config.constants.ts'
import { sourcesOf } from './sources-of.ts'

import type { ConfigContext, ConfigFlagValue, ConfigKeySpec, ConfigValue } from './config.types.ts'
import type { ConfigCheck, ConfigLayerRead } from './resolve-config.types.ts'

/** Why a flag may not set `spec`, undefined when it may. */
function flagRefusalOf(spec: ConfigKeySpec): string | undefined {
	if (spec.layer !== 'personal') return FLAG_NOT_PERSONAL_PROBLEM.replace('{key}', spec.key)
	if (!sourcesOf(spec).includes('flag')) return FLAG_NOT_ALLOWED_PROBLEM.replace('{key}', spec.key)
	return undefined
}

/** The specs of the call's registry, of the base registry and of every pack key (taken or refused), first by name. */
export function knownKeysOf(context: ConfigContext): ConfigKeySpec[] {
	const all = [
		...(context.keys ?? CONFIG_KEYS),
		...CONFIG_KEYS,
		...(context.packs ?? []).flatMap((pack) => pack.keys),
	]
	return all.filter((spec, index) => all.findIndex((other) => other.key === spec.key) === index)
}

/** The refusal text of one flag, undefined when it may set its key (a key of the resolution, then a known key the resolution leaves out, then a key no registry names). */
function flagProblemOf(params: {
	flag: ConfigFlagValue
	keys: readonly ConfigKeySpec[]
	known: readonly ConfigKeySpec[]
	personalRead: boolean
}): string | undefined {
	const { key, value } = params.flag
	const resolution = params.keys.find((spec) => spec.key === key)
	if (resolution !== undefined) {
		const refusal = flagRefusalOf(resolution)
		const problem = refusal ?? resolution.problemOf(value)
		if (problem !== undefined) return refusal ?? `'${key}' ${problem}`
		return params.personalRead
			? undefined
			: fillMessage({ template: FLAG_NOT_READ_PROBLEM, values: { key } })
	}
	const leftOut = params.known.find((spec) => spec.key === key)
	if (leftOut === undefined)
		return fillMessage({ template: FLAG_UNKNOWN_KEY_PROBLEM, values: { key } })
	return flagRefusalOf(leftOut) ?? fillMessage({ template: FLAG_NOT_READ_PROBLEM, values: { key } })
}

/** The checks of the flags given and the candidates of those accepted, from the `flag` source. */
export function flagsOf(params: {
	flags: readonly ConfigFlagValue[]
	keys: readonly ConfigKeySpec[]
	known: readonly ConfigKeySpec[]
	personalRead: boolean
}): ConfigLayerRead {
	const checks: ConfigCheck[] = []
	const candidates: ConfigValue[] = []
	for (const flag of params.flags) {
		const { key, value } = flag
		const problem = flagProblemOf({ ...params, flag })
		if (problem === undefined)
			candidates.push({ key, value, source: { kind: 'flag', flag: flag.flag } })
		else checks.push({ finding: { file: flag.flag, line: 0, key, problem }, refused: true })
	}
	return { checks, candidates }
}
