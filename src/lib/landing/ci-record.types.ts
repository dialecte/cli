import type { CheckRead, ChecksState } from '../host/host.types.ts'

/** The verb that read the checks and wrote the line. */
export type CiRecordSource = 'review' | 'approve'

/** One line of a lot's `ci.jsonl`: the checks of a change request's head as one verb read them. */
export type CiRecord = {
	schema: 1
	at: string
	by: CiRecordSource
	number: number
	head: string
	state: ChecksState
	checks: CheckRead[]
}

/** The newest line of a change request's head, and whether it proves the head green. */
export type CiEvidence = CiRecord & { green: boolean }
