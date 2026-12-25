import type { HostAdapter } from '../host/host.types.ts'
import type { KeepDecision } from '../store/keep-decisions.types.ts'
import type { HeldRunLock } from '../store/run-lock.types.ts'

/** What `lot land` lands: the lot checked out on `branch` in `worktree`, into `base`, through `host`. */
export type LandLotParams = {
	/** The lot's name, as its change request body and the next line name it. */
	lot: string
	worktree: string
	branch: string
	base: string
	lotFolder: string
	host: HostAdapter
	now: Date
	/** The lot's keep (KEEP 3.8): a kept lot's hints name no `lot close`; absent when it is not kept. */
	keep?: KeepDecision
}

/** What `landLotHeld` lands on: the landing's own params, and the run lock of the lot its caller holds. */
export type LandLotHeldParams = LandLotParams & { lock: HeldRunLock }

/** What `lot land` answers: its exit code and the lines it prints, in order. */
export type LandingResult = { exitCode: number; lines: string[] }

/** The landing record (`landing.json` in the lot's store folder). */
export type LandingRecord = {
	schema: number
	number: number
	url: string
	branch: string
	/** The tip pushed for the change request. */
	head: string
	at: string
}

/**
 * What the move onto origin's base did: nothing, or a line and the revision range of the commits it wrote (the merge
 * commit alone, or the commits a rebase replayed), which the commit holds read again; or its refusal and exit.
 */
export type OriginMove = { line?: string; wrote?: string } | { refusal: string; exitCode: number }
