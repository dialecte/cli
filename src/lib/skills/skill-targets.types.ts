import type { VendorId } from '../models/model-tiers.types.ts'

/** What a sync may do with a target's folder: write it, or leave it (reached through a link, or held by HEAD). */
export type SkillTargetKind = 'managed' | 'link' | 'committed'

/** One agent folder of a worktree that skills belong in. */
export type SkillTarget = {
	/** The `--agent` value of the target. */
	agent: string
	/** The target's skills folder, relative to the worktree. */
	folder: string
	kind: SkillTargetKind
}

export type SkillTargetsParams = {
	worktree: string
	/** The main checkout of the worktree's repository. */
	main: string
	env: Readonly<Record<string, string | undefined>>
}

/** What a sync of a worktree is asked with, beyond its targets. */
export type SyncChoices = {
	/** The vendor known here, in the main checkout or from the single vendor of a detected host. */
	vendor: VendorId | undefined
	/** A manifest of the main checkout says the contributor skills are installed. */
	contributing: boolean
}
