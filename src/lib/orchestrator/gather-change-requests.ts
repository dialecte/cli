/** The read-only gather of one repository's open change requests through the host port. */
import { realpathSync } from 'node:fs'

import type {
	OrchestrateGather,
	OrchestrateGatherChangeRequest,
} from '../../factory/json-schema/generated/orchestrate-gather.schema.generated.ts'
import type { HostAdapter, HostRefusal, ListedChangeRequest } from '../host/host.types.ts'

/** One listed change request with its checks and queue state read, or the first of their refusals. */
function gatheredOf(params: {
	root: string
	host: HostAdapter
	listed: ListedChangeRequest
}): OrchestrateGatherChangeRequest | HostRefusal {
	const { root, host, listed } = params
	const checks = host.readChecks({ root, number: listed.number })
	if ('refusal' in checks) return checks
	const queue = host.readQueued({ root, number: listed.number })
	if ('refusal' in queue) return queue
	// the checks' head: a push since the list never shows one head's checks under another
	return { ...listed, head: checks.head, queued: queue.queued, checks }
}

/**
 * Every open change request of the repository at `root`, each with its checks and queue state, or the first refusal
 * (no read follows it); nothing is written.
 *
 * @intent gather a repository's open change requests for the orchestrator
 * @internal
 */
// dialecte-allow duplicate-read: every open change request of one repository; the named reads each serve one lot's own
export function gatherChangeRequests(params: {
	root: string
	host: HostAdapter
}): OrchestrateGather | HostRefusal {
	const { root, host } = params
	const open = host.listOpenChangeRequests({ root })
	if ('refusal' in open) return open
	// taken once the list answered: a root that is gone is refused by the host, never thrown here
	const repository = realpathSync.native(root)
	const changeRequests: OrchestrateGatherChangeRequest[] = []
	for (const listed of open) {
		const gathered = gatheredOf({ root, host, listed })
		if ('refusal' in gathered) return gathered
		changeRequests.push(gathered)
	}
	return { schema: 1, repository, changeRequests }
}
