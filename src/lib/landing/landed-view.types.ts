import type { CiEvidence } from './ci-record.types.ts'

/**
 * What a CI-first lot that landed shows to tell what comes next: its pushed head, the CI evidence of that head, the
 * heads a person approved, and the worktree as it stands now (undefined when the worktree is gone; `dirty` undefined
 * when only its git files were read).
 */
export type LandedView = {
	head: string
	ci: CiEvidence | undefined
	approvedHeads: ReadonlySet<string>
	worktree: { head: string; dirty: boolean | undefined } | undefined
}

/** The part of a landed view the lot folder's three files hold (`landing.json`, `ci.jsonl`, `approvals.jsonl`). */
export type LandedFiles = Omit<LandedView, 'worktree'>
