/** The names the tier map holds, for the texts that must not name a model. */
import { NO_NAME_MODEL } from '../command-map/public-names.constants.ts'
import { MODEL_TIERS } from './model-tiers.constants.ts'

/**
 * Every model of the tier map but the no-name sentinel, in map order, then the first word of each that holds a space,
 * in the same order; not lowercased, not deduplicated.
 */
export function tierModelNames(): string[] {
	const models = Object.values(MODEL_TIERS.vendors)
		.flatMap((vendor) => Object.values(vendor.tiers))
		.map((tier) => tier.model)
		.filter((model) => model !== NO_NAME_MODEL)
	return [
		...models,
		...models.filter((model) => model.includes(' ')).map((model) => model.split(' ')[0]),
	]
}
