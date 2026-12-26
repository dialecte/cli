/** The tier map of one repository's person: the release's rows, the personal key `models` over them. */
import { readPersonalSettings } from '../config/read-personal-settings.ts'
import { MODEL_TIERS, VENDOR_IDS } from './model-tiers.constants.ts'

import type { ConfigContext } from '../config/config.types.ts'
import type { ModelTierMap } from './model-tiers.types.ts'

/**
 * `MODEL_TIERS` with each tier the personal settings of `context` name replaced whole. Throws `ConfigRefusal` as
 * `readPersonalSettings` does.
 */
export function personalTiersOf(context: ConfigContext): ModelTierMap {
	const { models = {} } = readPersonalSettings(context).values
	const vendors = VENDOR_IDS.map((vendor) => {
		const release = MODEL_TIERS.vendors[vendor]
		return [vendor, { ...release, tiers: { ...release.tiers, ...models[vendor] } }]
	})
	// one entry per vendor id
	return { vendors: Object.fromEntries(vendors) as ModelTierMap['vendors'] }
}
