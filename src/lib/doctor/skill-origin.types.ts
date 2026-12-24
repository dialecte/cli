import type { SkillSource, SyncManifest } from '../skills/sync-skills.types.ts'

/** One synced skill checked against the origin a sync would pick now. */
export type StaleSkillParams = {
	/** The agent skills folder of the project (`.claude/skills`), absolute. */
	skillsFolder: string
	source: SkillSource
	manifest: SyncManifest
}
