/** The watch of a station run on a call that completed and was never asked for. */
import { PROFILES } from '../profiles/profiles.constants.ts'
import { toolUpdateOf, unaskedCallOf } from '../unasked-call.ts'
import { closeFollowUpOf } from './stall-watch.ts'

import type { AgentConnection, Clock, RunnerEvent, RunnerSession } from '../runner.types.ts'
import type { HeardRequest, ToolUpdate, UnaskedCall } from '../unasked-call.types.ts'
import type { UnaskedWatch } from './unasked-watch.types.ts'

/** The call a permission event asks or answers for; an answer names it only when the rule gave it. */
function askedCallIdOf(event: RunnerEvent): string | undefined {
	if (event.kind === 'permission-answered') return event.toolCallId
	if (event.kind !== 'permission-asked') return undefined
	const { toolCallId } = event.request.toolCall
	return typeof toolCallId === 'string' ? toolCallId : undefined
}

/**
 * Judges every tool update of the session, skill loads left out. On the first call that completed unasked the turn
 * is cancelled; a prompt still not ended `CLOSE_WAIT_MILLISECONDS` later has its agent stopped.
 */
export function unaskedWatchOf(params: {
	session: RunnerSession
	connection: AgentConnection
	clock: Clock
}): UnaskedWatch {
	const { session, connection, clock } = params
	const profile = PROFILES[connection.agent.profile]
	const followUp = closeFollowUpOf({ connection, clock })
	const heard: HeardRequest[] = []
	/** The updates of each call, by its id. */
	const calls = new Map<string, ToolUpdate[]>()
	/** The calls that load a skill, by id: only one of a call's updates may name the tool. */
	const skillCalls = new Set<string>()
	let place = 0
	let found: UnaskedCall | undefined

	const unsubscribe = session.subscribe({
		listener(event) {
			if (found !== undefined) return
			// requests and updates are numbered together: the judge compares their places
			place += 1
			const askedId = askedCallIdOf(event)
			if (askedId !== undefined) heard.push({ id: askedId, index: place })
			if (event.kind !== 'update') return
			const update = toolUpdateOf({ update: event.update, index: place })
			if (update === undefined) return
			if (profile.loadsSkill({ update: event.update })) skillCalls.add(update.id)
			if (skillCalls.has(update.id)) return
			const updates = calls.get(update.id) ?? []
			calls.set(update.id, updates)
			updates.push(update)
			found = unaskedCallOf({ updates, heard })
			if (found === undefined) return
			followUp.arm()
			void session.cancel()
		},
	})

	return {
		unasked: () => found,
		stop() {
			unsubscribe()
			followUp.clear()
		},
	}
}
