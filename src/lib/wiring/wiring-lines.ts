/** The lines a verb prints for wiring faults (WIR-1 D6): pure, each fault worded by the route its verb takes. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { WIRING_LINES } from './wiring.constants.ts'

import type { WiringBriefFault, WiringVerb } from './wiring.types.ts'

/**
 * One line per fault. `brief`: the faults the new brief makes (`refused`) or both briefs share (`note`, led by `!`).
 * `approve`: the reason, with the route `lot approve` takes for the fault.
 */
export function wiringLinesOf(params: {
	faults: WiringBriefFault[]
	verb: WiringVerb
	lot: string
	/** `brief` only: the faults the stored brief has too print as notes. */
	shared?: boolean
}): string[] {
	const { verb, lot } = params
	return params.faults.map(function lineOf(fault) {
		const values = { ...fault.values, detail: fault.detail, lot }
		if (verb === 'brief')
			return params.shared
				? fillMessage({ template: WIRING_LINES.note, values })
				: fillMessage({ template: briefTemplateOf(fault), values })
		return fillMessage({ template: approveTemplateOf(fault), values })
	})
}

/** The `lot brief` route of a fault: only an unbound or shared site can be new there. */
function briefTemplateOf(fault: WiringBriefFault): string {
	if (fault.full === true) return WIRING_LINES.fullAtBrief
	return fault.kind === 'shared-behaviour'
		? WIRING_LINES.sharedAtBrief
		: WIRING_LINES.unboundAtBrief
}

/** The `lot approve` route of a fault. */
function approveTemplateOf(fault: WiringBriefFault): string {
	if (fault.kind === 'old-still-exported') return WIRING_LINES.stillExportedAtApprove
	if (fault.kind === 'outside-scope') return WIRING_LINES.outsideScopeAtApprove
	if (fault.full === true) return WIRING_LINES.fullAtApprove
	if (fault.kind === 'unbound' || fault.kind === 'shared-behaviour')
		return WIRING_LINES.boundAtApprove
	return WIRING_LINES.designAtApprove
}
