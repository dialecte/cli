import { REFUSAL_WHYS } from './records.constants.ts'

import type { FactoryRecord, RecordFault, StandingFaultsParams } from './records.types.ts'

/** Why a new record does not fit its stream; an unknown parent is no fault. */
export function standingFaultsOf(params: StandingFaultsParams): RecordFault[] {
	const { record, stream } = params
	const byId = new Map(
		stream.map(function keyed(stored) {
			return [stored.id, stored]
		}),
	)
	const idFaults = byId.has(record.id) ? [{ field: 'id', why: REFUSAL_WHYS.alreadyInStream }] : []
	const supersedingFaults = record.supersedes.flatMap(function targetFaults(target, index) {
		const why = misfitOf({ record, target: byId.get(target) })
		return why === undefined ? [] : [{ field: `supersedes[${index}]`, why }]
	})
	return [...idFaults, ...supersedingFaults]
}

function misfitOf(params: {
	record: FactoryRecord
	target: FactoryRecord | undefined
}): string | undefined {
	const { record, target } = params
	if (target === undefined) return REFUSAL_WHYS.notInStream
	if (target.kind !== record.kind) return REFUSAL_WHYS.otherKind
	const { subject } = record
	const isSameSubject = target.subject.kind === subject.kind && target.subject.id === subject.id
	return isSameSubject ? undefined : REFUSAL_WHYS.otherSubject
}
