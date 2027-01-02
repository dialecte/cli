/** The watch of a run on a call that ran without permission. */
import { PROFILES } from '../profiles/profiles.constants.ts'
import { toolUpdateOf, unaskedCallOf } from '../unasked-call.ts'
import { closeFollowUpOf } from './stall-watch.ts'

import type { AgentConnection, Clock, RunnerSession } from '../runner.types.ts'
import type { HeardRequest, ToolUpdate, UnaskedCall } from '../unasked-call.types.ts'
import type { RequestLedger, UnaskedWatch } from './unasked-watch.types.ts'

/**
 * An answer names its call only when the rule gave it: one from outside or from the runner is led back by its request
 * id. An answer heard before its request, as from a reader that answers at once, still counts for it.
 */
function requestLedgerOf(): RequestLedger {
	const heard: HeardRequest[] = []
	/** The call of each held request, by request id. */
	const callIds = new Map<string, string>()
	/** Whether each answered request withheld its call, by request id. */
	const withheld = new Map<string, boolean>()

	return {
		heard,
		hear({ event, index }) {
			if (event.kind === 'permission-asked') {
				const { toolCallId } = event.request.toolCall
				if (typeof toolCallId !== 'string') return
				callIds.set(event.requestId, toolCallId)
				const isWithheld = withheld.get(event.requestId) ?? true
				heard.push({ id: toolCallId, index, isWithheld })
			}
			if (event.kind !== 'permission-answered') return
			const isWithheld = event.decision !== 'allow'
			withheld.set(event.requestId, isWithheld)
			const id = event.toolCallId ?? callIds.get(event.requestId)
			if (id !== undefined) heard.push({ id, index, isWithheld })
		},
	}
}

/**
 * Judges every tool update of the session, skill loads left out. On the first call that ran without permission
 * the turn is cancelled; a prompt still not ended `CLOSE_WAIT_MILLISECONDS` later has its agent stopped.
 */
export function unaskedWatchOf(params: {
	session: RunnerSession
	connection: AgentConnection
	clock: Clock
}): UnaskedWatch {
	const { session, connection, clock } = params
	const profile = PROFILES[connection.agent.profile]
	const followUp = closeFollowUpOf({ connection, clock })
	const ledger = requestLedgerOf()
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
			ledger.hear({ event, index: place })
			if (event.kind !== 'update') return
			const update = toolUpdateOf({ update: event.update, index: place })
			if (update === undefined) return
			if (profile.loadsSkill({ update: event.update })) skillCalls.add(update.id)
			if (skillCalls.has(update.id)) return
			const updates = calls.get(update.id) ?? []
			calls.set(update.id, updates)
			updates.push({ ...update, ranAndFailed: profile.ranAndFailed({ update: event.update }) })
			found = unaskedCallOf({ updates, heard: ledger.heard })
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
