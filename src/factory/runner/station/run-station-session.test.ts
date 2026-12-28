import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { fakeClaudeRowOf } from '../__tests__/fake-agent-row.ts'
import { shortStateHome } from '../__tests__/relay-kit.ts'
/**
 * `runStationSession` on the fake agent with a reviewer plan: the session and its result, or the refusal of its open
 * (V-10).
 */
import { stationPlanFixtureOf } from '../__tests__/run-result-fixture.ts'
import { RUN_BUDGET } from '../run-budget.constants.ts'
import { CLOSE_WAIT_MILLISECONDS } from '../runner.constants.ts'
import { startAgent } from '../start-agent.ts'
import { runStationSession } from './run-station-session.ts'

import { describe, expect, it } from 'vitest'

import type { FakeAcpScript, FakeTurn, FakeTurnStep } from '../__tests__/fake-acp-script.types.ts'
import type { AgentConnection, Clock } from '../runner.types.ts'
import type { RunBounds, StationPlan } from './station-run.types.ts'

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

/** An update of one tool call, as the adapter sends it. */
function updateStep(update: Record<string, unknown>): FakeTurnStep {
	const params = { sessionId: 'session-claude', update: { toolCallId: 'call-a', ...update } }
	return { kind: 'notification', method: 'session/update', params }
}

/**
 * A call shown, then completed, as the adapter sends it: the kind and the title on the opening update only, the tool
 * name in `_meta` on both.
 */
function callSteps(params: { kind?: string; toolName?: string }): FakeTurnStep[] {
	const { kind, toolName } = params
	const meta = toolName === undefined ? {} : { _meta: { claudeCode: { toolName } } }
	const opening = { title: 'pwd', ...(kind !== undefined && { kind }), ...meta }
	return [
		updateStep({ sessionUpdate: 'tool_call', status: 'pending', ...opening }),
		updateStep({ sessionUpdate: 'tool_call_update', status: 'completed', ...meta }),
	]
}

const REQUEST_STEP: FakeTurnStep = {
	kind: 'permission',
	options: [{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' }],
	toolCall: { kind: 'execute', title: 'pwd', rawInput: { command: 'pwd' } },
}

function allowAll() {
	return { decision: 'allow' } as const
}

const APPROVE_STEP: FakeTurnStep = { kind: 'chunk', text: 'No finding.\nverdict: approve' }

const WAIT_STEP: FakeTurnStep = { kind: 'wait-for-cancel' }

/** The connection with a person outside it: each request its sessions hold is answered `allow`. */
function allowingOutsideOf(connection: AgentConnection): AgentConnection {
	return {
		...connection,
		async openSession(params) {
			const session = await connection.openSession(params)
			if ('refusal' in session) return session
			session.subscribe({
				listener(event) {
					if (event.kind !== 'permission-asked') return
					const { requestId } = event
					// once every reader has heard the request
					queueMicrotask(() => session.answerPermission({ requestId, decision: 'allow' }))
				},
			})
			return session
		},
	}
}

/** A skill load as the adapter may send it: only the opening update names the tool. */
const SKILL_LOAD_STEPS: readonly FakeTurnStep[] = [
	updateStep({
		sessionUpdate: 'tool_call',
		status: 'pending',
		title: 'pwd',
		kind: 'other',
		_meta: { claudeCode: { toolName: 'Skill' } },
	}),
	updateStep({ sessionUpdate: 'tool_call_update', status: 'completed' }),
]

/** The system clock, the runner's close wait cut to a tenth of a second. */
function shortCloseWaitClock(): Clock {
	const clock = createSystemClock()
	return {
		...clock,
		setTimeout({ callback, milliseconds }) {
			const wait = milliseconds === CLOSE_WAIT_MILLISECONDS ? 100 : milliseconds
			return clock.setTimeout({ callback, milliseconds: wait })
		},
	}
}

/** A turn that runs its steps, then says its verdict and ends by itself. */
function approvingTurnOf(steps: readonly FakeTurnStep[]): FakeTurn {
	return { steps: [...steps, APPROVE_STEP], end: END_TURN }
}

/** A turn that runs its steps, then waits to be cancelled. */
function waitingTurnOf(steps: readonly FakeTurnStep[]): FakeTurn {
	return { steps: [...steps, WAIT_STEP], end: { kind: 'cancelled' } }
}

const APPROVED = {
	outcome: { kind: 'ended', stopReason: 'end_turn' },
	exit: 0,
	verdict: 'approve',
	methods: ['session/prompt', 'session/close'],
}

/** The end of a run on a call of `callKind` never asked for: cancelled, and no verdict whatever was said. */
function unaskedEndOf(callKind: string) {
	return {
		outcome: { kind: 'unasked-call', callKind },
		exit: 18,
		verdict: undefined,
		methods: ['session/prompt', 'session/cancel', 'session/close'],
	}
}

/** Runs one turn through `runStationSession`: how it ended, and the calls of the session the agent received. */
async function ranTurnOf(params: {
	turn: FakeTurn
	/** The permission rule; the plan's own, which holds every request, when left out. */
	rule?: StationPlan['open']['permissionRule']
	/** What the run sees of the started agent; the agent itself when left out. */
	connectionOf?(connection: AgentConnection): AgentConnection
	/** The clock of the run; the system's when left out. */
	clock?: Clock
	stallMs?: number
}) {
	const { turn, rule = PLAN.open.permissionRule, connectionOf = (same) => same } = params
	const { clock = createSystemClock(), stallMs = 5_000 } = params
	const fake = fakeClaudeRowOf({ script: { turns: [turn] } })
	const home = shortStateHome()
	const connection = await startAgent({
		agent: fake.row,
		cwd: fake.folder,
		clock,
		stateHome: { environment: home.env },
	})
	try {
		if ('refusal' in connection) throw new Error(connection.line)

		const ran = await runStationSession({
			connection: connectionOf(connection),
			plan: { ...PLAN, open: { ...PLAN.open, permissionRule: rule } },
			bounds: { stallMs, budget: RUN_BUDGET },
			clock,
		})

		const sent = fake.received().map((message) => String(message.method))
		return {
			outcome: ran.result?.outcome,
			exit: ran.result?.exit,
			verdict: ran.result?.verdict,
			methods: sent.filter((method) => /^session\/(prompt|cancel|close)$/u.test(method)),
		}
	} finally {
		if (!('refusal' in connection)) await connection.stop()
		home.dispose()
		fake.dispose()
	}
}

describe('runStationSession: a completed tool call -> the run goes on only when the call was asked for or is exempt', () => {
	it.each<{
		name: string
		turn: FakeTurn
		/** The permission rule; every request is held when left out. */
		rule?: StationPlan['open']['permissionRule']
		expected: {
			outcome: unknown
			exit: number
			verdict: string | undefined
			methods: string[]
		}
	}>([
		{
			name: 'a command completed with no request, then the turn waits -> unasked-call, the turn cancelled',
			turn: waitingTurnOf(callSteps({ kind: 'execute' })),
			expected: unaskedEndOf('execute'),
		},
		{
			name: 'the agent ignores the cancel and ends with verdict: approve -> unasked-call, no verdict',
			turn: { ...approvingTurnOf(callSteps({ kind: 'execute' })), ignoreCancel: true },
			expected: unaskedEndOf('execute'),
		},
		{
			name: 'a call that states no kind completed with no request -> unasked-call, none',
			turn: waitingTurnOf(callSteps({})),
			expected: unaskedEndOf('none'),
		},
		{
			name: 'a call completed, its request heard only after -> unasked-call',
			turn: waitingTurnOf([...callSteps({ kind: 'execute' }), REQUEST_STEP]),
			rule: allowAll,
			expected: unaskedEndOf('execute'),
		},
		{
			name: 'a call asked, allowed by the rule, completed, then verdict: approve -> ended, approve',
			turn: approvingTurnOf([REQUEST_STEP, ...callSteps({ kind: 'execute' })]),
			rule: allowAll,
			expected: APPROVED,
		},
		{
			name: 'a read completed with no request -> ended, approve',
			turn: approvingTurnOf(callSteps({ kind: 'read' })),
			expected: APPROVED,
		},
		{
			name: 'a search completed with no request -> ended, approve',
			turn: approvingTurnOf(callSteps({ kind: 'search' })),
			expected: APPROVED,
		},
		{
			name: 'a thought completed with no request -> ended, approve',
			turn: approvingTurnOf(callSteps({ kind: 'think' })),
			expected: APPROVED,
		},
		{
			name: 'a skill load completed with no request -> ended, approve',
			turn: approvingTurnOf(callSteps({ kind: 'other', toolName: 'Skill' })),
			expected: APPROVED,
		},
		{
			name: 'a skill load whose completed update names no tool -> ended, approve',
			turn: approvingTurnOf(SKILL_LOAD_STEPS),
			expected: APPROVED,
		},
		{
			name: 'another tool of kind other completed with no request -> unasked-call, other',
			turn: waitingTurnOf(callSteps({ kind: 'other', toolName: 'mcp__server__tool' })),
			expected: unaskedEndOf('other'),
		},
	])('$name', async ({ turn, rule, expected }) => {
		await expect(ranTurnOf({ turn, rule })).resolves.toEqual(expected)
	})

	it('the agent ignores the cancel and never ends its turn -> stopped after the close wait, unasked-call', async () => {
		const turn: FakeTurn = { ...waitingTurnOf(callSteps({ kind: 'execute' })), ignoreCancel: true }
		// a person's stop, long after the close wait: it ends a run that nothing else ends, and must not be needed
		let isStoppedFromOutside = false
		let fallback: NodeJS.Timeout | undefined
		function stoppableOf(connection: AgentConnection): AgentConnection {
			fallback = setTimeout(() => {
				isStoppedFromOutside = true
				void connection.stop()
			}, 8_000)
			return connection
		}

		const ran = await ranTurnOf({
			turn,
			connectionOf: stoppableOf,
			clock: shortCloseWaitClock(),
			// past the fallback: the stall never ends this turn
			stallMs: 60_000,
		}).finally(() => clearTimeout(fallback))

		expect({ ...ran, isStoppedFromOutside }).toEqual({
			...unaskedEndOf('execute'),
			// the second cancel and the close are the stop's own, before the agent is killed
			methods: ['session/prompt', 'session/cancel', 'session/cancel', 'session/close'],
			isStoppedFromOutside: false,
		})
	}, 20_000)

	it('a call held, allowed from outside, completed, then verdict: approve -> ended, approve', async () => {
		const turn = approvingTurnOf([REQUEST_STEP, ...callSteps({ kind: 'execute' })])

		await expect(ranTurnOf({ turn, connectionOf: allowingOutsideOf })).resolves.toEqual(APPROVED)
	})
})
