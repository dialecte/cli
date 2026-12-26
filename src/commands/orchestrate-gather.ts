/** `orchestrate gather`: one repository's open change requests, as lines or as the gather document. */
import { hostNounsOf } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { gatherChangeRequests } from '../lib/orchestrator/gather-change-requests.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { ORCHESTRATE_GATHER_TEXTS, SHORT_HEAD_LENGTH } from './orchestrate.constants.ts'

import type { OrchestrateGatherChangeRequest } from '../factory/json-schema/generated/orchestrate-gather.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'

/** The read-only gather of the repository at `root`: exit 0, or exit 1 with the host's refusal (nothing partial). */
export function orchestrateGather(params: {
	root: string
	json: boolean
	host: HostAdapter
}): CommandResult {
	const { root, json, host } = params
	const gathered = gatherChangeRequests({ root, host })
	if ('refusal' in gathered) {
		const output = json
			? jsonOf({ error: gathered.refusal, next: null })
			: textOf([gathered.refusal])
		return { exitCode: 1, output }
	}
	if (json) return { exitCode: 0, output: jsonOf(gathered, 2) }
	const lines =
		gathered.changeRequests.length === 0
			? [
					fillMessage({
						template: ORCHESTRATE_GATHER_TEXTS.noneOpen,
						values: hostNounsOf({ root }),
					}),
				]
			: gathered.changeRequests.map(lineOf)
	return { exitCode: 0, output: textOf(lines) }
}

/** One change request's line: number and title, its head, its draft and queued marks, its checks. */
function lineOf(changeRequest: OrchestrateGatherChangeRequest): string {
	const { number, title, head, draft, queued, checks } = changeRequest
	return [
		`#${number} ${title}`,
		head.slice(0, SHORT_HEAD_LENGTH),
		...(draft ? [ORCHESTRATE_GATHER_TEXTS.draft] : []),
		...(queued ? [ORCHESTRATE_GATHER_TEXTS.queued] : []),
		checksTextOf(checks),
	].join(ORCHESTRATE_GATHER_TEXTS.separator)
}

/** The failing checks' names, else the pending ones', else the checks' state. */
function checksTextOf(checks: OrchestrateGatherChangeRequest['checks']): string {
	const { state, failing, pending } = checks
	if (failing.length > 0)
		return fillMessage({
			template: ORCHESTRATE_GATHER_TEXTS.failing,
			values: { names: failing.join(', ') },
		})
	if (pending.length > 0)
		return fillMessage({
			template: ORCHESTRATE_GATHER_TEXTS.pending,
			values: { names: pending.join(', ') },
		})
	return fillMessage({ template: ORCHESTRATE_GATHER_TEXTS.checks, values: { state } })
}
