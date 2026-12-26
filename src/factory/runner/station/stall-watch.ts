import { CLOSE_WAIT_MILLISECONDS } from '../runner.constants.ts'

import type { ClockTimer } from '../../../lib/progress/clock.types.ts'
import type { AgentConnection, Clock, RunnerSession } from '../runner.types.ts'
import type { CloseFollowUp, StallWatch } from './stall-watch.types.ts'

/**
 * What follows a cancel the runner sent: the agent is stopped `CLOSE_WAIT_MILLISECONDS` later unless cleared, armed
 * once however many events the agent keeps sending.
 */
export function closeFollowUpOf(params: {
	connection: AgentConnection
	clock: Clock
}): CloseFollowUp {
	const { connection, clock } = params
	let timer: ClockTimer | undefined
	return {
		arm() {
			timer ??= clock.setTimeout({
				callback() {
					void connection.stop()
				},
				milliseconds: CLOSE_WAIT_MILLISECONDS,
			})
		},
		clear() {
			if (timer !== undefined) clock.clearTimeout(timer)
		},
	}
}

/**
 * Watches a prompt in flight: every event of the session resets a timer of `stallMs` on the clock (a held permission
 * does not pause it). When it fires the turn is cancelled and the silence kept; a prompt still not ended
 * `CLOSE_WAIT_MILLISECONDS` later has its agent stopped.
 */
export function stallWatchOf(params: {
	session: RunnerSession
	connection: AgentConnection
	stallMs: number
	clock: Clock
}): StallWatch {
	const { session, connection, stallMs, clock } = params
	let timer: ClockTimer | undefined
	const followUp = closeFollowUpOf({ connection, clock })
	let lastEventAt = clock.now()
	let silence: { silentMs: number } | undefined

	function fire(): void {
		silence = { silentMs: clock.now() - lastEventAt }
		followUp.arm()
		void session.cancel()
	}

	function arm(): void {
		if (timer !== undefined) clock.clearTimeout(timer)
		timer = clock.setTimeout({ callback: fire, milliseconds: stallMs })
	}

	const unsubscribe = session.subscribe({
		listener() {
			if (silence !== undefined) return
			lastEventAt = clock.now()
			arm()
		},
	})
	arm()

	return {
		stalled: () => silence,
		stop() {
			unsubscribe()
			if (timer !== undefined) clock.clearTimeout(timer)
			followUp.clear()
		},
	}
}
