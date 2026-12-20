import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { CLASS_SOURCES, REGISTRY_FINDING_FILE, REGISTRY_RULE_PROBLEMS } from './config.constants.ts'

import type { ConfigFinding, ConfigKeySpec } from './config.types.ts'

/** What breaks the registry rule for one key, undefined when it holds. */
function problemOf(spec: ConfigKeySpec): string | undefined {
	const allowed = CLASS_SOURCES[spec.layer]
	if (spec.sources !== undefined) {
		if (spec.sources.length === 0) return REGISTRY_RULE_PROBLEMS.empty
		const outside = spec.sources.filter((source) => !allowed.includes(source))
		if (outside.length > 0)
			return fillMessage({
				template: REGISTRY_RULE_PROBLEMS.outsideClass,
				values: { sources: outside.join(', '), layer: spec.layer, allowed: allowed.join(', ') },
			})
		if (spec.sources.includes('environment') && spec.environment === undefined)
			return REGISTRY_RULE_PROBLEMS.environmentWithoutVariable
	}
	if (spec.environment !== undefined && spec.layer !== 'personal')
		return fillMessage({
			template: REGISTRY_RULE_PROBLEMS.variableOutsidePersonal,
			values: { variable: spec.environment, layer: spec.layer },
		})
	return undefined
}

/** The registry rule: one finding per key whose layers leave its class, or that reads the environment outside a personal class. */
export function registryProblemsOf(params: { keys: readonly ConfigKeySpec[] }): ConfigFinding[] {
	return params.keys.flatMap((spec) => {
		const problem = problemOf(spec)
		return problem === undefined
			? []
			: [
					{
						file: REGISTRY_FINDING_FILE,
						line: 0,
						key: spec.key,
						problem: `'${spec.key}' ${problem}`,
					},
				]
	})
}
