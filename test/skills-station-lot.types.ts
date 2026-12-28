import type { VendorId } from '../src/lib/models/model-tiers.types.ts'

/** One sync of a checkout's skills, as `skills sync --agent <agents> --no-agents-file` runs it. */
export type SkillsSyncParams = {
	folder: string
	agents: string
	vendor: VendorId | undefined
}
