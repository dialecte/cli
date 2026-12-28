/**
 * `settledOf` with a call that was never asked for beside another cause: only an interrupt beats it, and the run
 * keeps no verdict.
 */
import { settledOf } from './run-result.ts'

import { describe, expect, it } from 'vitest'

import type { StationOutcomeReading } from './station-run.types.ts'

const APPROVED: StationOutcomeReading = {
	outcome: { kind: 'ended', stopReason: 'end_turn' },
	verdict: 'approve',
	verdictFrom: 'station',
}

const UNASKED = { outcome: { kind: 'unasked-call', callKind: 'execute' } }

describe('settledOf: an unasked call beside another cause -> only an interrupt beats it', () => {
	it.each<{
		name: string
		interrupted?: boolean
		stoppedByOutside?: boolean
		stalled?: { silentMs: number }
		settled: unknown
	}>([
		{
			name: 'with an interrupt -> stopped by interrupt',
			interrupted: true,
			settled: { outcome: { kind: 'stopped', by: 'interrupt' } },
		},
		{ name: 'with a stop from outside -> unasked-call', stoppedByOutside: true, settled: UNASKED },
		{ name: 'with a stall -> unasked-call', stalled: { silentMs: 200 }, settled: UNASKED },
		{
			name: 'with an ended reading that has a verdict -> unasked-call, no verdict',
			settled: UNASKED,
		},
	])('$name', ({ interrupted = false, stoppedByOutside = false, stalled, settled }) => {
		expect(
			settledOf({
				reading: APPROVED,
				interrupted,
				stoppedByOutside,
				stalled,
				unasked: { kind: 'execute' },
			}),
		).toStrictEqual(settled)
	})
})
