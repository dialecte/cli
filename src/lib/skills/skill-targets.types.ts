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

export type SyncChoicesParams = SkillTargetsParams & {
	/** The targets a sync may write, in the folders' order. */
	targets: readonly SkillTarget[]
}

/** The targets one sync writes, with the vendor it remembers in them. */
export type SyncGroup = { targets: SkillTarget[]; vendor: VendorId | undefined }

/** What the syncs of a worktree are asked with. */
export type SyncChoices = {
	/** One per vendor the targets remember, claude's first. */
	groups: SyncGroup[]
	/** A manifest of the main checkout says the contributor skills are installed. */
	contributing: boolean
}
