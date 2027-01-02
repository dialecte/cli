import { TIER_NAMES } from '../models/model-tiers.constants.ts'
import { COST_TOKEN_PARTS, TIER_WEIGHTS } from './cost-index.constants.ts'
import { knownOf } from './token-totals.ts'

import type { ModelTierName } from '../models/model-tiers.types.ts'
import type { ServedWord } from './served-model.types.ts'
import type { ReportedTokens, StationTokenTotal } from './token-totals.types.ts'

/** The parts that cost, times the weight; `unknown` unless the asked model served and at least one part is known. */
export function costIndexOf(params: {
	tokens: ReportedTokens | null
	tier: string | null
	served: ServedWord
}): StationTokenTotal {
	const { tokens } = params
	const tier = TIER_NAMES.find((name) => name === params.tier)
	const known = COST_TOKEN_PARTS.map((field) => knownOf({ value: tokens?.[field] })).filter(
		(part) => part !== null,
	)
	if (params.served !== 'asked' || tier === undefined || known.length === 0)
		return { value: null, exactness: 'unknown' }
	const value = known.reduce((sum, part) => sum + part, 0) * weightOf({ tier })
	const whole = known.length === COST_TOKEN_PARTS.length && !tokens?.atLeast
	return { value, exactness: whole ? 'exact' : 'atLeast' }
}

/** The weight of a tier. */
function weightOf(params: { tier: ModelTierName }): number {
	return TIER_WEIGHTS[params.tier]
}
