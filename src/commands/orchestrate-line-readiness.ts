/**
 * What a person line would do if run now (P5, `lineReadinessOf`): its form is read first (`lineFormOf`), then the verb's own readers
 * judge it without running it. A refusal reads as the verb prints it for the same words, the host is not asked for
 * anything the verb would not ask first, and nothing is written.
 */
import { placeRefusalOf } from '../lib/cli-floor/verb-places.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { createHost } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { parseInvocation } from '../lib/parse-invocation.ts'
import { approvalReadinessOf } from './lot-approve-readiness.ts'
import { approvePreHostOf, openChangeRequestOf } from './lot-approve.ts'
import { designApprovalReadinessOf } from './lot-design-approve-readiness.ts'
import { SYSTEM_TEMPORARY_ROOTS } from './lot-design.constants.ts'
import { designAskOf, designLotPlaceOf, designNotAtWorkOf } from './lot-design.ts'
import { lineFormOf } from './orchestrate-line-form.ts'
import { LINE_FORM_REASONS } from './orchestrate-line-readiness.constants.ts'

import type { OrchestratePersonLinesReadiness } from '../factory/json-schema/generated/orchestrate-person-lines.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { JudgedVerb } from './orchestrate-line-readiness.types.ts'

export function lineReadinessOf(params: {
	text: string
	host?: HostAdapter
	sharedTemporaryRoots?: readonly string[]
	now?: Date
}): OrchestratePersonLinesReadiness {
	const form = lineFormOf({ text: params.text })
	if ('reason' in form) return { state: 'refused', verb: null, reasons: [form.reason] }
	const { folder, words } = form
	const [command, name, ...rest] = words
	const verb = command === 'lot' ? judgedVerbOf({ name, rest }) : undefined
	if (verb === undefined)
		return { state: 'unchecked', verb: null, reasons: [LINE_FORM_REASONS.notApprove] }
	if (parseInvocation({ argv: words, commandNames: ['lot'] }).kind !== 'run')
		return { state: 'refused', verb: null, reasons: [LINE_FORM_REASONS.onlyHelp] }
	const argv = [name as string, ...rest]
	const placeRefusal = placeRefusalOf({ cwd: folder, argv })
	if (placeRefusal !== undefined)
		return refusedBy({ verb, result: placeRefusal, lotVerb: name as string })
	const refusal =
		verb === 'approve'
			? approveRefusalOf({ cwd: folder, argv: rest, host: params.host })
			: designRefusalOf({ cwd: folder, argv: rest, params })
	if (refusal === undefined) return { state: 'ready', verb, reasons: [] }
	return Array.isArray(refusal)
		? { state: 'refused', verb, reasons: refusal }
		: refusedBy({ verb, result: refusal, lotVerb: name as string })
}

/** The judged verb `lot <name> <rest>` asks for; undefined for any other. */
function judgedVerbOf(params: {
	name: string | undefined
	rest: readonly string[]
}): JudgedVerb | undefined {
	if (params.name === 'approve') return 'approve'
	return params.name === 'design' && params.rest.includes('--approve')
		? 'design-approve'
		: undefined
}

/** A refusal's result as the readiness: a usage refusal named as such, the others line by line. */
function refusedBy(params: {
	verb: JudgedVerb
	result: CommandResult
	lotVerb: string
}): OrchestratePersonLinesReadiness {
	const { result } = params
	const reasons =
		result.output === renderLotUsage()
			? [fillMessage({ template: LINE_FORM_REASONS.notThisVerb, values: { verb: params.lotVerb } })]
			: result.output.split('\n')
	return { state: 'refused', verb: params.verb, reasons }
}

/** Why `lot approve` would refuse these words; undefined when it would take them. Reads, never records. */
function approveRefusalOf(params: {
	cwd: string
	argv: string[]
	host: HostAdapter | undefined
}): CommandResult | string[] | undefined {
	const pre = approvePreHostOf({ cwd: params.cwd, argv: params.argv })
	if ('exitCode' in pre) return pre
	const { place, landing, reopenRead } = pre
	const host = params.host ?? createHost()
	const changeRequest = openChangeRequestOf({ host, place, number: landing.number })
	if ('exitCode' in changeRequest) return changeRequest
	const checks = host.readChecks({ root: place.worktree, number: changeRequest.number })
	const readiness = approvalReadinessOf({
		host,
		place,
		changeRequest,
		checks,
		landed: landing.head,
		reopenRead,
	})
	return 'reasons' in readiness ? [...readiness.reasons] : undefined
}

/** Why `lot design --approve` would refuse these words; undefined when it would take them. Writes nothing. */
function designRefusalOf(params: {
	cwd: string
	argv: string[]
	params: { sharedTemporaryRoots?: readonly string[]; now?: Date }
}): CommandResult | undefined {
	const { cwd } = params
	const asked = designAskOf({ argv: params.argv })
	if (asked === undefined || asked.request.kind !== 'approve')
		return { exitCode: 2, output: renderLotUsage() }
	const { request } = asked
	const place = designLotPlaceOf({ cwd, id: asked.id, json: asked.json })
	if ('exitCode' in place) return place
	const notAtWork = designNotAtWorkOf({ place })
	if (notAtWork !== undefined) return notAtWork
	const readiness = designApprovalReadinessOf({
		place,
		roots: {
			cwd,
			sharedTemporaryRoots: params.params.sharedTemporaryRoots ?? SYSTEM_TEMPORARY_ROOTS,
		},
		by: request.by,
		reason: request.reason,
		verdicts: request.verdicts,
		at: (params.params.now ?? new Date()).toISOString(),
	})
	return 'refusal' in readiness ? readiness.refusal : undefined
}
