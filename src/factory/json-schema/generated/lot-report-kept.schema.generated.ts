// Generated from lot-report-kept.schema.json by npm run schema:generate. Do not edit.

import type { LotExitError, LotExitUsage, LotExitVersion } from './lot-exit.schema.generated.ts'
import type { LotStatusKept, LotStatusState } from './lot-status.schema.generated.ts'

/** The answer of lot report --kept --json */
export type LotReportKept = LotReportKeptJson | LotExitError | LotExitUsage

/** Every kept lot of the stores, sorted by name. */
export type LotReportKeptJson = {
	schema: LotExitVersion
	lots: readonly LotReportKeptLot[]
}

/** One kept lot: its state (or damaged), its keep, whether its worktree and branch are still there, and the next command. */
export type LotReportKeptLot = {
	lot: string
	state: LotStatusState | 'damaged'
	kept: LotStatusKept
	worktree: LotReportKeptPresence
	branch: LotReportKeptPresence
	next: string | null
}

export type LotReportKeptPresence = 'present' | 'gone' | 'unknown'
