/**
 * The hard bound of one runner process, on the run's clock: past it the process group is stopped, and the run is
 * timed out only when its leader had not exited by then. The timer stays armed after the leader exited, so a group
 * member that outlives it and still holds the run's output is stopped at the bound (the run does not settle before).
 */
import type { ClockTimer } from '../progress/clock.types.ts'
import type { RunBound, RunBoundParams } from './run-bound.types.ts'

export function createRunBound(params: RunBoundParams): RunBound {
	const { clock, timeoutMs, kill } = params
	let timer: ClockTimer | undefined
	let leaderExited = false
	let ranOut = false
	return {
		arm: function arm(pid) {
			if (timeoutMs === undefined) return
			timer = clock.setTimeout({
				callback: function stopRun() {
					timer = undefined
					if (!leaderExited) ranOut = true
					kill(pid)
				},
				milliseconds: timeoutMs,
			})
		},
		exited: function exited() {
			leaderExited = true
		},
		timedOut: function timedOut() {
			return ranOut
		},
		disarm: function disarm() {
			if (timer !== undefined) clock.clearTimeout(timer)
			timer = undefined
		},
	}
}
