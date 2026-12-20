/**
 * The chat seam's prompt outcomes (design SO4-A section 2, rules R11, R12, R15, R19, cases C-1 to C-5, C-10, C-11): a
 * turn ending, cancelled, rate-limited, needing sign-in, failing in the agent, exited or broken on stdout -> one
 * outcome each; the session kept after a cancel, a sign-in need or an agent error. `promptOutcomeOf` is pure: its
 * table is direct.
 */
import {
	END_TURN,
	agentAliveOf,
	eventually,
	openedOf,
	promptTextsOf,
	scriptOf,
	summaryOf,
	turnOf,
} from './__tests__/chat-kit.ts'
import { lifecycleKitOf, lockFilesOf } from './__tests__/lifecycle-kit.ts'
import { promptOutcomeOf } from './prompt-outcome.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeTurnEnd } from './__tests__/fake-acp-script.types.ts'
import type { JsonRpcAnswer } from './json-rpc.types.ts'
import type { PromptOutcome, RunnerEvent } from './runner.types.ts'

const kit = lifecycleKitOf()

afterEach(async () => {
	await kit.cleanup()
})

const ENDED: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }

describe('promptOutcomeOf: a result or an error -> one outcome', () => {
	it.each<{ name: string; answer: JsonRpcAnswer; outcome: PromptOutcome }>([
		{ name: 'end_turn', answer: { result: { stopReason: 'end_turn' } }, outcome: ENDED },
		{
			name: 'max_tokens',
			answer: { result: { stopReason: 'max_tokens' } },
			outcome: { kind: 'ended', stopReason: 'max_tokens' },
		},
		{
			name: 'max_turn_requests',
			answer: { result: { stopReason: 'max_turn_requests' } },
			outcome: { kind: 'ended', stopReason: 'max_turn_requests' },
		},
		{
			name: 'refusal',
			answer: { result: { stopReason: 'refusal' } },
			outcome: { kind: 'ended', stopReason: 'refusal' },
		},
		{
			name: 'cancelled',
			answer: { result: { stopReason: 'cancelled' } },
			outcome: { kind: 'cancelled' },
		},
		{
			name: '-32003 with a reset time and a pool id',
			answer: {
				error: {
					code: -32003,
					message: 'rate limited',
					data: { resetsAt: '2026-12-21T10:00:00Z', poolId: 'pool-a' },
				},
			},
			outcome: { kind: 'rate-limited', resetsAt: '2026-12-21T10:00:00Z', pool: 'pool-a' },
		},
		{
			name: '-32003 without data',
			answer: { error: { code: -32003, message: 'rate limited' } },
			outcome: { kind: 'rate-limited' },
		},
		{
			name: '-32000 auth required',
			answer: { error: { code: -32000, message: 'sign in' } },
			outcome: { kind: 'sign-in-needed' },
		},
		{
			name: '-32603 with an error kind',
			answer: {
				error: { code: -32603, message: 'link down', data: { errorKind: 'transport_lost' } },
			},
			outcome: {
				kind: 'agent-error',
				code: -32603,
				message: 'link down',
				errorKind: 'transport_lost',
			},
		},
		{
			name: 'any other code, no data',
			answer: { error: { code: -32010, message: 'odd' } },
			outcome: { kind: 'agent-error', code: -32010, message: 'odd' },
		},
		{
			name: 'a result with no stop reason',
			answer: { result: {} },
			outcome: { kind: 'protocol-error', detail: expect.any(String) as unknown as string },
		},
		{
			name: 'a result with a stop reason the protocol does not know',
			answer: { result: { stopReason: 'daydreaming' } },
			outcome: { kind: 'protocol-error', detail: expect.any(String) as unknown as string },
		},
	])('$name', ({ answer, outcome }) => {
		expect(promptOutcomeOf({ answer })).toEqual(outcome)
	})
})

describe('prompt: a turn ending', () => {
	it('a prompt -> one text part for the session, the turn ended, observation counts it', async () => {
		const { fake, session } = await openedOf({ kit, script: scriptOf({ turns: [turnOf({})] }) })

		await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual(ENDED)

		expect(fake.received().filter((message) => message.method === 'session/prompt')).toEqual([
			expect.objectContaining({
				params: { sessionId: 'session-a', prompt: [{ type: 'text', text: 'first' }] },
			}),
		])
		expect(session.observation()).toMatchObject({ prompts: 1, outcomes: [ENDED] })
	})

	it('a turn with a notice inside -> events in order: started, updates and the notice relayed, ended', async () => {
		const { session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({
						steps: [
							{ kind: 'chunk', text: 'one' },
							{ kind: 'notification', method: 'quota/status_update', params: { left: 5 } },
							{ kind: 'chunk', text: 'two' },
						],
					}),
				],
			}),
		})
		const events: RunnerEvent[] = []
		expect(session.subscribe({ listener: (event) => events.push(event) })).toEqual(
			expect.any(Function),
		)

		await expect(session.prompt({ text: 'first', from: 'runner' })).resolves.toEqual(ENDED)

		expect(events.map(summaryOf)).toEqual([
			'prompt-started:runner',
			'update:agent_message_chunk',
			'notice:quota/status_update',
			'update:agent_message_chunk',
			'prompt-ended:ended',
		])
		expect(events.find((event) => event.kind === 'notice')).toMatchObject({ params: { left: 5 } })
	})
})

describe('prompt: cancel', () => {
	it('cancel while the agent streams -> the turn cancelled, a notification for the session; the next prompt ends end_turn', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({
						steps: [{ kind: 'chunk', text: 'one' }, { kind: 'wait-for-cancel' }],
						end: { kind: 'cancelled' },
					}),
					turnOf({}),
				],
			}),
		})
		const first = expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual({
			kind: 'cancelled',
		})
		await eventually({ check: () => promptTextsOf(fake).length === 1 })

		await expect(session.cancel()).resolves.toBeUndefined()
		await first

		const cancels = fake.received().filter((message) => message.method === 'session/cancel')
		expect(cancels).toEqual([expect.objectContaining({ params: { sessionId: 'session-a' } })])
		expect(cancels[0]?.id).toBeUndefined()
		await expect(session.prompt({ text: 'second', from: 'outside' })).resolves.toEqual(ENDED)
		expect(promptTextsOf(fake)).toEqual(['first', 'second'])
	})
})

describe('prompt: an error from the agent is an outcome, not a throw', () => {
	it('-32003 with a reset time and a pool id -> rate-limited; the agent still runs', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({
						end: {
							kind: 'error',
							code: -32003,
							message: 'rate limited',
							data: { resetsAt: '2026-12-21T10:00:00Z', poolId: 'pool-a' },
						},
					}),
				],
			}),
		})

		await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual({
			kind: 'rate-limited',
			resetsAt: '2026-12-21T10:00:00Z',
			pool: 'pool-a',
		})

		expect(agentAliveOf(fake)).toBe(true)
	})

	it.each<{ name: string; end: FakeTurnEnd; outcome: PromptOutcome }>([
		{
			name: '-32000 sign-in expired mid-run -> sign-in-needed',
			end: { kind: 'error', code: -32000, message: 'sign in again' },
			outcome: { kind: 'sign-in-needed' },
		},
		{
			name: '-32603 transport_lost -> agent-error with code, message and error kind',
			end: {
				kind: 'error',
				code: -32603,
				message: 'link down',
				data: { errorKind: 'transport_lost' },
			},
			outcome: {
				kind: 'agent-error',
				code: -32603,
				message: 'link down',
				errorKind: 'transport_lost',
			},
		},
	])(
		'$name; the agent still runs, no authenticate sent, the next prompt is sent',
		async ({ end, outcome }) => {
			const { fake, session } = await openedOf({
				kit,
				script: scriptOf({ turns: [turnOf({ end }), turnOf({})] }),
			})

			await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual(outcome)
			await expect(session.prompt({ text: 'second', from: 'outside' })).resolves.toEqual(ENDED)

			expect(agentAliveOf(fake)).toBe(true)
			expect(fake.received().map((message) => message.method)).not.toContain('authenticate')
			expect(promptTextsOf(fake)).toEqual(['first', 'second'])
		},
	)
})

describe('prompt: the agent gone or broken', () => {
	it('exit 3 mid-turn -> exited with the code and the stderr tail, an exit event, the lock released', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({ steps: [{ kind: 'stderr', text: 'boom' }], end: { kind: 'exit', code: 3 } }),
				],
			}),
		})
		const events: RunnerEvent[] = []
		expect(session.subscribe({ listener: (event) => events.push(event) })).toEqual(
			expect.any(Function),
		)

		await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual({
			kind: 'exited',
			exit: { code: 3, signal: null, stderrTail: expect.stringContaining('boom') },
		})

		await expect(
			eventually({ check: () => events.some((event) => event.kind === 'exit') }),
		).resolves.toBe(true)
		expect(events.find((event) => event.kind === 'exit')).toMatchObject({
			exit: { code: 3, stderrTail: expect.stringContaining('boom') },
		})
		await expect(eventually({ check: () => lockFilesOf(fake.folder).length === 0 })).resolves.toBe(
			true,
		)
	})

	it('a stdout line that is not JSON-RPC -> protocol-error, the agent stopped', async () => {
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({
				turns: [
					turnOf({
						steps: [
							{ kind: 'chunk', text: 'one' },
							{ kind: 'raw-line', line: 'this is not json' },
						],
						end: END_TURN,
					}),
				],
			}),
		})

		await expect(session.prompt({ text: 'first', from: 'outside' })).resolves.toEqual({
			kind: 'protocol-error',
			detail: expect.any(String),
		})

		await expect(eventually({ check: () => !agentAliveOf(fake) })).resolves.toBe(true)
	})
})
