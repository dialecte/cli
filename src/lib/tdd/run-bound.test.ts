import { createFakeClock } from '../../../test/fake-clock.ts'
import { createRunBound } from './run-bound.ts'

import { describe, expect, it } from 'vitest'

const BOUND_MS = 1_000
const PID = 4242

/** A bound on a fake clock, with the pids it was asked to stop. */
function boundOf(params: { timeoutMs?: number }) {
	const clock = createFakeClock()
	const stopped: number[] = []
	const bound = createRunBound({
		clock,
		...(params.timeoutMs !== undefined && { timeoutMs: params.timeoutMs }),
		kill: (pid) => stopped.push(pid),
	})
	return { clock, stopped, bound }
}

describe('createRunBound', () => {
	it('the bound runs out while the leader runs → timed out, its group stopped once', () => {
		const { clock, stopped, bound } = boundOf({ timeoutMs: BOUND_MS })

		bound.arm(PID)
		clock.advance(BOUND_MS)

		expect({ timedOut: bound.timedOut(), stopped }).toEqual({
			timedOut: true,
			stopped: [PID],
		})
	})

	it('the bound runs out after the leader exited → not timed out, the group still stopped once', () => {
		const { clock, stopped, bound } = boundOf({ timeoutMs: BOUND_MS })

		bound.arm(PID)
		bound.exited()
		const afterExit = { stopped: [...stopped], pending: clock.pending() }
		clock.advance(BOUND_MS)

		expect({ afterExit, timedOut: bound.timedOut(), stopped }).toEqual({
			afterExit: { stopped: [], pending: 1 },
			timedOut: false,
			stopped: [PID],
		})
	})

	it('the leader exits one millisecond before the bound → not timed out, the group stopped once', () => {
		const { clock, stopped, bound } = boundOf({ timeoutMs: BOUND_MS })

		bound.arm(PID)
		clock.advance(BOUND_MS - 1)
		bound.exited()
		const beforeTheBound = { stopped: [...stopped], pending: clock.pending() }
		clock.advance(1)

		expect({ beforeTheBound, timedOut: bound.timedOut(), stopped }).toEqual({
			beforeTheBound: { stopped: [], pending: 1 },
			timedOut: false,
			stopped: [PID],
		})
	})

	it('the bound runs out first, the leader exits after → still timed out', () => {
		const { clock, bound } = boundOf({ timeoutMs: BOUND_MS })

		bound.arm(PID)
		clock.advance(BOUND_MS)
		bound.exited()

		expect(bound.timedOut()).toBe(true)
	})

	it('disarmed, then an exit reported → no timer left, nothing changes', () => {
		const { clock, stopped, bound } = boundOf({ timeoutMs: BOUND_MS })

		bound.arm(PID)
		bound.disarm()
		const pendingAfterDisarm = clock.pending()
		bound.exited()
		clock.advance(BOUND_MS)

		expect({ pendingAfterDisarm, timedOut: bound.timedOut(), stopped }).toEqual({
			pendingAfterDisarm: 0,
			timedOut: false,
			stopped: [],
		})
	})

	it('no bound → nothing is armed and the run is never timed out', () => {
		const { clock, bound } = boundOf({})

		bound.arm(PID)

		expect({ pending: clock.pending(), timedOut: bound.timedOut() }).toEqual({
			pending: 0,
			timedOut: false,
		})
	})
})
