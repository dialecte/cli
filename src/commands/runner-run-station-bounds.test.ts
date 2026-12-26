/**
 * `runStation` when the run is cut short: a turn that stays silent past the stall bound, and an interrupt at each
 * moment of the run (mid-turn, after the session opened, while the start is recorded, and a turn the agent's exit
 * ends). Every end is written once; the lock is gone once `runStation` resolves. The lines are written out here,
 * never read from the constants under test.
 */
import { agentAliveOf, eventually } from '../factory/runner/__tests__/chat-kit.ts'
import { requestsOf } from '../factory/runner/__tests__/lifecycle-kit.ts'
import { RUN_BUDGET } from '../factory/runner/run-budget.constants.ts'
import { pickOf, startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { FakeAgent } from '../factory/runner/__tests__/fake-agent-row.ts'
import type { LotEvent } from '../lib/events/event.types.ts'

const ATTESTED = {
	session: 'session-claude',
	agent: 'claude-agent-acp',
	processStarted: expect.any(String),
}

/** The attestation of an end nobody acted on, a turn reporting no usage. */
const SEEN = {
	...ATTESTED,
	outside: { prompts: 0, answers: 0, cancels: 0 },
	tokenExactness: 'atLeast',
}

/** A turn that waits for a cancel, which ends it. */
const SILENT_TURN = {
	steps: [{ kind: 'wait-for-cancel' as const }],
	end: { kind: 'cancelled' as const },
}

/** Whether the fake has been sent the station's prompt. */
function promptedOf(fake: FakeAgent): boolean {
	return requestsOf({ fake, method: 'session/prompt' }).length > 0
}

/** The end fields a stopped run records: verdict failed, exit 12, attested, no verdict origin. */
function endFieldsOf(event: LotEvent | undefined): Record<string, unknown> {
	return pickOf({ event, keys: ['kind', 'verdict', 'exit', 'runner'] })
}

describe('runStation: a turn silent past the stall bound -> cancelled and ended stalled', () => {
	it('a turn waiting for a cancel, a stall bound of 200 ms -> session/cancel sent, the end verdict failed, exit 11', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			bounds: { stallMs: 200, budget: RUN_BUDGET },
			script: { turns: [SILENT_TURN] },
			check: async (run) => {
				await run.running

				expect(requestsOf({ fake: run.fake, method: 'session/cancel' })).toHaveLength(1)
				expect(endFieldsOf(startAndEndOf(run.recorded()).end)).toEqual({
					kind: 'station.end',
					verdict: 'failed',
					exit: 11,
					runner: SEEN,
				})
			},
		})
	})
})

describe('runStation: an interrupt -> the run stopped by interrupt, one end, the lock gone', () => {
	it('the captured hook called mid-turn -> the end verdict failed, exit 12, attested, written before the hook returns', async () => {
		let hook: (() => void) | undefined
		let removed = 0
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [SILENT_TURN] },
			deps: () => ({
				onInterrupt: (registered) => {
					hook = registered
					return () => {
						removed += 1
					}
				},
			}),
			check: async (run) => {
				await expect(
					eventually({ check: () => hook !== undefined && promptedOf(run.fake) }),
				).resolves.toBe(true)

				hook?.()
				// synchronous: nothing awaited between the hook and the read
				const endsAtOnce = run.recorded().filter((event) => event.kind === 'station.end')
				await run.running

				expect(endsAtOnce.map(endFieldsOf)).toEqual([
					{ kind: 'station.end', verdict: 'failed', exit: 12, runner: SEEN },
				])
				expect(run.recorded().filter((event) => event.kind === 'station.end')).toHaveLength(1)
				expect(run.locks()).toEqual([])
				expect(removed).toBe(1)
			},
		})
	})

	it('the hook called as it is registered, before the start (a start that throws when reached) -> nothing recorded, the session closed, the lock gone', async () => {
		let removed = 0
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [] },
			deps: () => ({
				onInterrupt: (registered) => {
					registered()
					return () => {
						removed += 1
					}
				},
				station: () => {
					throw new Error('the start was reached')
				},
			}),
			check: async (run) => {
				await run.running

				expect(run.recorded()).toEqual([])
				expect(run.fake.received().map((message) => message.method)).toEqual([
					'initialize',
					'session/new',
					'session/set_config_option',
					'session/set_config_option',
					'session/close',
				])
				expect(run.locks()).toEqual([])
				expect(removed).toBe(1)
				await expect(eventually({ check: () => !agentAliveOf(run.fake) })).resolves.toBe(true)
			},
		})
	})

	it('the hook called while the start is recorded, which then records it -> one start and one end (exit 12, verdict failed), both attested, no prompt sent', async () => {
		let hook: (() => void) | undefined
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [SILENT_TURN] },
			deps: ({ base }) => ({
				onInterrupt: (registered) => {
					hook = registered
					return () => undefined
				},
				station: (call) => {
					if (call.words.includes('start')) hook?.()
					return base.station(call)
				},
			}),
			check: async (run) => {
				await run.running

				const events = run.recorded()
				expect(events.map((event) => event.kind)).toEqual(['station.start', 'station.end'])
				expect(events[0]?.runner).toEqual(ATTESTED)
				expect(endFieldsOf(events[1])).toEqual({
					kind: 'station.end',
					verdict: 'failed',
					exit: 12,
					runner: { ...SEEN, tokenExactness: 'exact' },
				})
				expect(requestsOf({ fake: run.fake, method: 'session/prompt' })).toEqual([])
				expect(run.locks()).toEqual([])
			},
		})
	})

	it('the deps answering interrupted while the agent exits with code 3 mid-turn -> one end exit 12, verdict failed (stopped by interrupt, not exited)', async () => {
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [{ steps: [], end: { kind: 'exit', code: 3 } }] },
			deps: ({ fake }) => ({ interrupted: () => promptedOf(fake) }),
			check: async (run) => {
				await run.running

				const ends = run.recorded().filter((event) => event.kind === 'station.end')
				expect(ends.map(endFieldsOf)).toEqual([
					{ kind: 'station.end', verdict: 'failed', exit: 12, runner: SEEN },
				])
			},
		})
	})
})
