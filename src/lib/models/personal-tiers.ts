/** The tier map of one repository's person: the release's rows, the personal key `models` over them. */
import { ConfigRefusal } from '../config/config-refusal.ts'
import { resolveConfig } from '../config/resolve-config.ts'
import { MODEL_TIERS, VENDOR_IDS } from './model-tiers.constants.ts'

import type { ConfigContext } from '../config/config.types.ts'
import type { ModelTierMap, PersonalModels } from './model-tiers.types.ts'

/**
 * `MODEL_TIERS` with each tier the personal settings of `context` name replaced whole. Throws `ConfigRefusal` with
 * the refusals of the settings resolution; a setting left in an old home is not looked for (`models` never had one).
 */
export function personalTiersOf(context: ConfigContext): ModelTierMap {
	const resolved = resolveConfig(context)
	if (resolved.refusals.length > 0) throw new ConfigRefusal(resolved.refusals)
	// the value passed the key's check, the shape PersonalModels names
	const models = (resolved.values.find((value) => value.key === 'models')?.value ??
		{}) as PersonalModels
	const vendors = VENDOR_IDS.map((vendor) => {
		const release = MODEL_TIERS.vendors[vendor]
		return [vendor, { ...release, tiers: { ...release.tiers, ...models[vendor] } }]
	})
	// one entry per vendor id
	return { vendors: Object.fromEntries(vendors) as ModelTierMap['vendors'] }
}
