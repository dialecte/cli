import type { ChangeRequestLot } from './lot-describe.types.ts'

/** A ready lot in a CI-first repository: its change request landed at the worktree's HEAD, its hand-over entry pending. */
export type ReadyLot = ChangeRequestLot & { head: string }
