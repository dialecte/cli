import { PACK_FINDING_FILE, PACK_KEY_CONFLICT_PROBLEM } from './config.constants.ts'
import { registryProblemsOf } from './registry-problems.ts'

import type {
	ComposedRegistry,
	ConfigFinding,
	ConfigKeySpec,
	SettingsPack,
} from './config.types.ts'

/** The findings of one pack's keys against the keys taken so far: a reused name, or a key breaking the registry rule. */
function packFindingsOf(params: { pack: SettingsPack; taken: readonly ConfigKeySpec[] }): {
	findings: ConfigFinding[]
	refused: Set<ConfigKeySpec>
} {
	const { pack, taken } = params
	const file = PACK_FINDING_FILE.replace('{name}', pack.name)
	const findings: ConfigFinding[] = []
	const refused = new Set<ConfigKeySpec>()
	const seen = new Set(taken.map((spec) => spec.key))
	for (const spec of pack.keys) {
		if (seen.has(spec.key)) {
			findings.push({
				file,
				line: 0,
				key: spec.key,
				problem: PACK_KEY_CONFLICT_PROBLEM.replace('{key}', spec.key),
			})
			refused.add(spec)
			continue
		}
		seen.add(spec.key)
		for (const problem of registryProblemsOf({ keys: [spec] })) {
			findings.push({ ...problem, file })
			refused.add(spec)
		}
	}
	return { findings, refused }
}

/** The base registry then each pack's keys in order; a conflicting or rule-breaking pack key is refused. */
export function composeRegistry(params: {
	base: readonly ConfigKeySpec[]
	packs: readonly SettingsPack[]
}): ComposedRegistry {
	const keys = [...params.base]
	const conflicts: ConfigFinding[] = []
	for (const pack of params.packs) {
		const { findings, refused } = packFindingsOf({ pack, taken: keys })
		conflicts.push(...findings)
		keys.push(...pack.keys.filter((spec) => !refused.has(spec)))
	}
	return { keys, conflicts }
}
