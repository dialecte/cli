/**
 * `settledOf` with a call that was never asked for beside another cause: only an interrupt beats it, and the run
 * keeps no verdict. `runResultOf` beside it: a run that was cut short is partial, so never attested exact.
 */
import { runObservationOf } from '../__tests__/run-result-fixture.ts'
import { runnerAttestationOf } from './run-outcome.ts'
import { runResultOf, settledOf } from './run-result.ts'

import { describe, expect, it } from 'vitest'

import type { PromptOutcome } from '../runner.types.ts'
import type { StationOutcomeReading, StationRunOutcome } from './station-run.types.ts'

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

const ENDED: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }

type SettledCase = { outcome: StationRunOutcome; partial: boolean }

/** One row per kind a run can settle to: the type check holds the list whole. */
const SETTLED: Record<StationRunOutcome['kind'], SettledCase> = {
	ended: { outcome: ENDED, partial: false },
	'no-verdict': { outcome: { kind: 'no-verdict' }, partial: false },
	'outside-verdict': { outcome: { kind: 'outside-verdict' }, partial: false },
	cancelled: { outcome: { kind: 'cancelled' }, partial: true },
	budget: {
		outcome: { kind: 'budget', stoppedBy: 'runner', limit: 'maxContextTokens' },
		partial: true,
	},
	'rate-limited': { outcome: { kind: 'rate-limited' }, partial: true },
	'sign-in-needed': { outcome: { kind: 'sign-in-needed' }, partial: true },
	'agent-error': { outcome: { kind: 'agent-error', code: 1, message: 'no' }, partial: true },
	'mode-escaped': { outcome: { kind: 'mode-escaped', mode: 'other' }, partial: true },
	exited: {
		outcome: { kind: 'exited', exit: { code: 1, signal: null, stderrTail: '' } },
		partial: true,
	},
	'protocol-error': { outcome: { kind: 'protocol-error', detail: 'no' }, partial: true },
	stalled: { outcome: { kind: 'stalled', silentMs: 200 }, partial: true },
	stopped: { outcome: { kind: 'stopped', by: 'outside' }, partial: true },
	'unasked-call': { outcome: { kind: 'unasked-call', callKind: 'execute' }, partial: true },
	'relay-failed': { outcome: { kind: 'relay-failed', detail: 'no' }, partial: true },
	'print-failed': { outcome: { kind: 'print-failed', detail: 'no' }, partial: true },
}

describe('runResultOf: each settled outcome over whole turns -> partial unless its turn ended by itself', () => {
	it.each(Object.values(SETTLED))('$outcome.kind', ({ outcome, partial }) => {
		const observation = runObservationOf({ outcomes: [ENDED] })

		expect(runResultOf({ reading: { outcome }, observation }).partial).toBe(partial)
	})
})

describe('runResultOf: a run cut short -> never attested exact', () => {
	it('stopped by interrupt, every part reported as zero -> the zeros kept, partial, attested at least', () => {
		const zeros = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 }
		const result = runResultOf({
			reading: { outcome: { kind: 'stopped', by: 'interrupt' } },
			observation: runObservationOf({ tokens: zeros, outcomes: [{ kind: 'cancelled' }] }),
		})

		expect({
			observation: result.observation,
			partial: result.partial,
			exactness: runnerAttestationOf({ session: 's', agent: 'a', result }).tokenExactness,
		}).toStrictEqual({
			observation: runObservationOf({ tokens: { ...zeros }, outcomes: [{ kind: 'cancelled' }] }),
			partial: true,
			exactness: 'atLeast',
		})
	})

	it.each<{ name: string; cut: PromptOutcome }>([
		{ name: 'a cancelled turn', cut: { kind: 'cancelled' } },
		{ name: 'a rate-limited turn', cut: { kind: 'rate-limited' } },
	])('$name, then one that ended by itself -> partial', ({ cut }) => {
		const result = runResultOf({
			reading: { outcome: ENDED },
			observation: runObservationOf({ outcomes: [cut, ENDED] }),
		})

		expect(result.partial).toBe(true)
	})

	it('a run that ended with a partial observation -> partial', () => {
		const result = runResultOf({
			reading: { outcome: ENDED },
			observation: runObservationOf({ partial: true, outcomes: [ENDED] }),
		})

		expect(result.partial).toBe(true)
	})
})
