import type { ModelTierName } from '../models/model-tiers.types.ts'
import type { TokenField } from './token-totals.types.ts'

/** What one token costs per tier, relative to `fast`. */
export const TIER_WEIGHTS: Readonly<Record<ModelTierName, number>> = {
	fast: 1,
	standard: 4,
	strong: 16,
	frontier: 48,
}

/** The token parts that cost: a cache read does not. */
export const COST_TOKEN_PARTS: readonly TokenField[] = ['input', 'output', 'cacheWrite']
