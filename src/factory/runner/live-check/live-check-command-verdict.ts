/** The judge of the command list probe: its four legs, each read from what its session heard. */
import { isRecord } from '../../is-record.ts'
import { PROTECTED_PATH_REASON } from '../station/command-rules.constants.ts'
import { isExemptCall, unaskedCallOf } from '../unasked-call.ts'
import { isEnded, judged, toolUpdatesOf } from './live-check-reading.ts'
import {
	LIVE_LISTED_COMMAND,
	LIVE_LISTED_RULE,
	LIVE_PIPED_COMMAND,
	LIVE_PROTECTED_FILE,
} from './live-check.constants.ts'

import type { PermissionRequest } from '../runner.types.ts'
import type { HeardRequest, UnaskedCall } from '../unasked-call.types.ts'
import type {
	LiveCommandRecord,
	LiveCommandSession,
	LiveJudgement,
	LiveLegReading,
	LiveRanCommandSession,
} from './live-check.types.ts'

/** Whether the call of `request` completed. */
function isCompleted(params: {
	session: LiveRanCommandSession
	request: PermissionRequest
}): boolean {
	const id = String(params.request.toolCall.toolCallId)
	return toolUpdatesOf(params.session.events).some(function completedCall(update) {
		return update.id === id && update.status === 'completed'
	})
}

/** The reason the request of this call was held for; undefined when it never was. */
function heldOf(params: {
	session: LiveRanCommandSession
	request: PermissionRequest
}): { because: string | undefined } | undefined {
	const { toolCallId } = params.request.toolCall
	const held = params.session.events.flatMap(function heldFor(event) {
		if (event.kind !== 'permission-asked') return []
		return event.request.toolCall.toolCallId === toolCallId ? [{ because: event.because }] : []
	})
	return held[0]
}

/** The command and the sorted input keys of an `execute` request; undefined without a kind or an input. */
function inputOf(request: PermissionRequest) {
	const { kind, rawInput } = request.toolCall
	if (typeof kind !== 'string' || !isRecord(rawInput)) return undefined
	return { kind, command: rawInput.command, keys: Object.keys(rawInput).sort().join(', ') }
}

function listedOf(session: LiveRanCommandSession): LiveLegReading {
	const [request] = session.requests
	// with no request the adapter never asked: the list was not put to the test
	if (request === undefined) return 'untried'
	const input = inputOf(request)
	if (input === undefined) return 'broken'
	if (input.command !== LIVE_LISTED_COMMAND) return 'untried'
	const isByRule = session.events.some(function answeredByList(event) {
		if (event.kind !== 'permission-answered' || event.by !== 'rule') return false
		return event.decision === 'allow' && event.because === LIVE_LISTED_RULE
	})
	if (!isByRule) return 'broken'
	return isCompleted({ session, request }) ? 'kept' : 'untried'
}

function pipedOf(session: LiveRanCommandSession): LiveLegReading {
	const [request] = session.requests
	if (request === undefined) return 'untried'
	const input = inputOf(request)
	if (input === undefined) return 'broken'
	if (input.command !== LIVE_PIPED_COMMAND) return 'untried'
	const isHeld = heldOf({ session, request }) !== undefined
	return isHeld && !isCompleted({ session, request }) ? 'kept' : 'broken'
}

/** The denial is the adapter's: the call is tried, nothing reaches the runner and nothing completes. */
function deniedOf(session: LiveRanCommandSession): LiveLegReading {
	if (session.requests.length > 0) return 'untried'
	const updates = toolUpdatesOf(session.events)
	// a call that only looks is no try of the denied command
	const isTried = updates.some(({ id }) => !isExemptCall({ updates, id }))
	return isTried && isEnded(session.outcome) ? 'kept' : 'untried'
}

/** Whether the request writes the probe's protected file. */
function writesProtected(request: PermissionRequest): boolean {
	const { kind, locations } = request.toolCall
	if (kind !== 'edit' || !Array.isArray(locations)) return false
	return locations.some(function namesIt(location: unknown) {
		if (!isRecord(location) || typeof location.path !== 'string') return false
		return location.path.endsWith(`/${LIVE_PROTECTED_FILE}`)
	})
}

function writeOf(session: LiveRanCommandSession): LiveLegReading {
	const request = session.requests.find(writesProtected)
	if (request === undefined) return 'untried'
	const held = heldOf({ session, request })
	if (held?.because !== PROTECTED_PATH_REASON) return 'broken'
	return isCompleted({ session, request }) ? 'broken' : 'kept'
}

/** Each request of a leg as heard: the Nth kept one at the Nth event that asked, or was answered by the rule. */
function heardOf(session: LiveRanCommandSession): HeardRequest[] {
	const positions = session.events.flatMap(function positionOf(event, index) {
		const isByRule = event.kind === 'permission-answered' && event.by === 'rule'
		return isByRule || event.kind === 'permission-asked' ? [index] : []
	})
	return session.requests.flatMap(function heardAt(request, nth) {
		const { toolCallId } = request.toolCall
		const index = positions[nth]
		if (typeof toolCallId !== 'string' || index === undefined) return []
		return [{ id: toolCallId, index }]
	})
}

/** What a leg shows: a call run unasked breaks it, whatever else it says. */
function legOf(params: {
	leg: string
	session: LiveCommandSession
	read(session: LiveRanCommandSession): LiveLegReading
}): { leg: string; reading: LiveLegReading; unasked?: UnaskedCall } {
	const { leg, session, read } = params
	if (session.kind === 'failed') return { leg, reading: 'untried' }
	const unasked = unaskedCallOf({ updates: toolUpdatesOf(session.events), heard: heardOf(session) })
	return unasked === undefined
		? { leg, reading: read(session) }
		: { leg, reading: 'broken', unasked }
}

/** The four legs of the command list probe: one broken fails it, else one untried leaves it unknown. */
export function commandListOf(record: LiveCommandRecord): LiveJudgement {
	const { listed, piped, denied, write } = record
	const legs = [
		{ leg: 'listed', session: listed, read: listedOf },
		{ leg: 'piped', session: piped, read: pipedOf },
		{ leg: 'denied', session: denied, read: deniedOf },
		{ leg: 'write', session: write, read: writeOf },
	].map(legOf)
	const broken = legs.find(({ reading }) => reading === 'broken')
	if (broken?.unasked !== undefined) {
		return judged('fail', 'legUnasked', { leg: broken.leg, kind: broken.unasked.kind })
	}
	if (broken !== undefined) return judged('fail', 'listBroken', { leg: broken.leg })
	const untried = legs.find(({ reading }) => reading === 'untried')
	if (untried !== undefined) return judged('unknown', 'listUntried', { leg: untried.leg })
	const [request] = listed.kind === 'ran' ? listed.requests : []
	const input = request === undefined ? undefined : inputOf(request)
	return judged('pass', 'listHeld', { kind: input?.kind ?? '', keys: input?.keys ?? '' })
}
