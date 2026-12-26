import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { fakeClaudeRowOf } from '../__tests__/fake-agent-row.ts'
import { shortStateHome } from '../__tests__/relay-kit.ts'
/**
 * `runStationSession` on the fake agent with a reviewer plan: the session and its result, or the refusal of its open
 * (V-10).
 */
import { stationPlanFixtureOf } from '../__tests__/run-result-fixture.ts'
import { RUN_BUDGET } from '../run-budget.constants.ts'
import { startAgent } from '../start-agent.ts'
import { runStationSession } from './run-station-session.ts'

import { describe, expect, it } from 'vitest'

import type { FakeAcpScript } from '../__tests__/fake-acp-script.types.ts'
import type { RunBounds } from './station-run.types.ts'

const END_TURN = { kind: 'result', stopReason: 'end_turn' } as const

const APPROVING: FakeAcpScript['turns'] = [
	{ steps: [{ kind: 'chunk', text: 'No finding.\nverdict: approve' }], end: END_TURN },
]

const HAIKU_ONLY: FakeAcpScript['session'] = {
	sessionId: 'session-claude',
	models: [{ value: 'haiku' }],
	model: 'haiku',
	modes: ['default'],
	mode: 'default',
}

const PLAN = stationPlanFixtureOf({
	station: 'reviewer',
	step: null,
	round: 1,
	verdicts: { words: ['approve', 'fix-then-repass'], required: true },
	judges: true,
})

describe('runStationSession: a plan on a started agent -> its session and result, or the refusal of its open', () => {
	it.each<{
		name: string
		script: Partial<FakeAcpScript>
		/** The bounds of the call; a 5 s stall and the default budget when left out. */
		bounds?: Partial<RunBounds>
		answer: Record<string, unknown>
		methods: string[]
	}>([
		{
			name: 'a turn ending verdict: approve -> the session and an ended result with approve, the session closed',
			script: { turns: APPROVING },
			answer: {
				session: expect.objectContaining({ sessionId: 'session-claude' }),
				result: expect.objectContaining({
					via: 'acp',
					outcome: { kind: 'ended', stopReason: 'end_turn' },
					verdict: 'approve',
					verdictFrom: 'station',
					exit: 0,
				}),
			},
			methods: ['session/prompt', 'session/close'],
		},
		{
			name: 'an open the agent refuses -> the refusal and no result',
			script: { session: HAIKU_ONLY },
			answer: {
				session: {
					refusal: 'model-not-offered',
					line: 'the agent does not offer the resolved model: sonnet',
				},
			},
			methods: ['session/close'],
		},
		{
			name: 'a turn that says nothing for the stall bound -> a stalled result, the turn cancelled, the session closed',
			script: { turns: [{ steps: [{ kind: 'wait-for-cancel' }], end: { kind: 'cancelled' } }] },
			bounds: { stallMs: 200 },
			answer: {
				session: expect.objectContaining({ sessionId: 'session-claude' }),
				result: expect.objectContaining({
					outcome: { kind: 'stalled', silentMs: expect.any(Number) },
					exit: 11,
				}),
			},
			methods: ['session/prompt', 'session/cancel', 'session/close'],
		},
		{
			name: 'a context over the budget of the bounds, under the plan budget -> a budget result',
			script: {
				turns: [{ steps: [{ kind: 'usage', used: 2_000, size: 200_000 }], end: END_TURN }],
			},
			bounds: { budget: { ...RUN_BUDGET, maxContextTokens: 1_000 } },
			answer: {
				session: expect.objectContaining({ sessionId: 'session-claude' }),
				result: expect.objectContaining({
					outcome: expect.objectContaining({ kind: 'budget', limit: 'maxContextTokens' }),
					exit: 4,
				}),
			},
			methods: ['session/prompt', 'session/close'],
		},
	])('$name', async ({ script, bounds, answer, methods }) => {
		const fake = fakeClaudeRowOf({ script })
		const home = shortStateHome()
		const clock = createSystemClock()
		const connection = await startAgent({
			agent: fake.row,
			cwd: fake.folder,
			clock,
			stateHome: { environment: home.env },
		})
		try {
			if ('refusal' in connection) throw new Error(connection.line)

			await expect(
				runStationSession({
					connection,
					plan: PLAN,
					bounds: { stallMs: 5_000, budget: RUN_BUDGET, ...bounds },
					clock,
				}),
			).resolves.toEqual(answer)

			const sent = fake.received().map((message) => message.method)
			expect(sent.filter((method) => methods.includes(String(method)))).toEqual(methods)
		} finally {
			if (!('refusal' in connection)) await connection.stop()
			home.dispose()
			fake.dispose()
		}
	})
})
