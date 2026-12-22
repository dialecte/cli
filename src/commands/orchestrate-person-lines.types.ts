/** The types of `dialecte orchestrate person-lines`. */
import type { OrchestratePersonLinesReadiness } from '../factory/json-schema/generated/orchestrate-person-lines.schema.generated.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { PersonQueueEntry } from '../lib/orchestrator/person-queue.types.ts'

/** What `orchestratePersonLines` takes: the queue file, the output mode and what the readiness checks may be handed. */
export type OrchestratePersonLinesParams = {
	/** The folder the queue path is relative to. */
	cwd: string
	/** The queue file, absolute or relative to `cwd`. */
	queue: string
	json: boolean
	/** The host the approve lines are judged against; the real one when left out. */
	host?: HostAdapter
	/** The roots shared by every checkout, handed to the design readiness; the system ones when left out. */
	sharedTemporaryRoots?: readonly string[]
}

/** One driver's open entries, each with what its line would do (null for a question). */
export type JudgedDriver = {
	driver: string
	entries: { entry: PersonQueueEntry; readiness: OrchestratePersonLinesReadiness | null }[]
}
