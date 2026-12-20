import { ConfigRefusal } from './config-refusal.ts'
import { resolveConfig } from './resolve-config.ts'

import type { ConfigContext, PolicySettings } from './config.types.ts'

/** The policy keys' effective values; throws `ConfigRefusal` with the refusals of the policy file. */
export function readPolicySettings(context: ConfigContext): PolicySettings {
	const resolved = resolveConfig({ ...context, layers: ['policy'] })
	if (resolved.refusals.length > 0) throw new ConfigRefusal(resolved.refusals)
	// every value passed its key's check, the shape PolicySettings names
	return Object.fromEntries(
		resolved.values.map((value) => [value.key, value.value]),
	) as PolicySettings
}
