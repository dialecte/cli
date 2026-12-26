import type { VendorProfileId } from '../runner.types.ts'
import type { TierResolution } from './resolve-tier.types.ts'

/** The profiles that resolve a tier to a model: a profile with no entry (`acp-generic`) resolves nothing. */
export const TIER_RESOLUTION: Readonly<Partial<Record<VendorProfileId, TierResolution>>> = {
	'claude-code': { vendor: 'anthropic' },
}
