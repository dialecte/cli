import type { VendorId } from '../../../lib/models/model-tiers.types.ts'

/** How a profile reads the tier map: the vendor family whose row it serves. */
export type TierResolution = { vendor: VendorId }
