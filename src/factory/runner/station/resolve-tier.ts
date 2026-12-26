import { TIER_RESOLUTION } from './resolve-tier.constants.ts'
import { stationRefusalOf } from './station-refusal.ts'

import type { ModelTierName } from '../../../lib/models/model-tiers.types.ts'
import type { ResolvedTier, VendorProfileId } from '../runner.types.ts'
import type { RunnerVocabulary, StationRunRefusal } from './station-run.types.ts'

/** The model a profile offers for a tier: the tier map's name through the alias reader, or a refusal. */
export function resolveTier(params: {
	profile: VendorProfileId
	tier: ModelTierName
	vocabulary: RunnerVocabulary
}): ResolvedTier | StationRunRefusal {
	const { profile, tier, vocabulary } = params
	const resolution = TIER_RESOLUTION[profile]
	const entry = resolution && vocabulary.tiers.vendors[resolution.vendor].tiers[tier]
	const model = entry && vocabulary.modelAlias(entry.model)
	if (entry === undefined || model === undefined) {
		return stationRefusalOf({ refusal: 'tier-unresolved', values: { profile, tier } })
	}
	return { tier, model, ...(entry.effort !== undefined && { effort: entry.effort }) }
}
