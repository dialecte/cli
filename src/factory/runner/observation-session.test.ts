/**
 * The observation and the run budget through the fake agent (design SO4-A section 4, cases E-1 to E-5): tokens from
 * `usage` only, served models, cost and peak context, a context budget crossed mid-turn (one turn's bound), a total
 * budget crossed at a turn's end, a turn without a result marked partial, the duration from the injected clock.
 */
import { createFakeClock } from '../../../test/fake-clock.ts'
import { openedOf, promptTextsOf, scriptOf, summaryOf, turnOf } from './__tests__/chat-kit.ts'
import { lifecycleKitOf, openOf, requestsOf } from './__tests__/lifecycle-kit.ts'
import { FIRST_USAGE, SECOND_USAGE, SUMMED_TOKENS, resultEndOf } from './__tests__/usage-kit.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeUsage } from './__tests__/fake-acp-script.types.ts'
import type { PromptOutcome, RunnerEvent } from './runner.types.ts'

const kit = lifecycleKitOf()

afterEach(async () => {
	await kit.cleanup()
})

const ENDED: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }
const BUDGET_REFUSED: PromptOutcome = {
	kind: 'budget',
	stoppedBy: 'runner',
	limit: 'maxTotalTokens',
}

describe('a session through the fake agent', () => {
	it('E-1: two prompts with usage and model usage -> tokens from usage only, served models, peak context, cost, partial false', async () => {
		const script = scriptOf({
			turns: [
				turnOf({
					steps: [
						{ kind: 'chunk', text: 'used 1000000 tokens on model z' },
						{ kind: 'usage', used: 1000, size: 200_000, cost: { amount: 0.5, currency: 'USD' } },
					],
					end: resultEndOf({ usage: FIRST_USAGE, models: ['a'] }),
				}),
				turnOf({
					steps: [
						{ kind: 'usage', used: 2000, size: 200_000, cost: { amount: 1.25, currency: 'USD' } },
					],
					end: resultEndOf({ usage: SECOND_USAGE, models: ['a', 'b'] }),
				}),
			],
		})
		const { session } = await openedOf({ kit, script })
		await session.prompt({ text: 'one', from: 'runner' })
		await session.prompt({ text: 'two', from: 'runner' })
		expect(session.observation()).toMatchObject({
			askedTier: 'standard',
			agentPin: 'agent-a@1.2.3',
			tokens: SUMMED_TOKENS,
			servedModels: ['a', 'b'],
			peakContext: { used: 2000, size: 200_000 },
			cost: { amount: 1.25, currency: 'USD' },
			prompts: 2,
			partial: false,
		})
	})

	it('E-2: a generic profile result with no per-model usage -> served models unknown, tokens still summed', async () => {
		const script = scriptOf({ turns: [turnOf({ end: resultEndOf({ usage: FIRST_USAGE }) })] })
		const fake = kit.fakeOf({ script, profile: 'acp-generic' })
		const connection = await kit.start({ fake })
		const session = await connection.openSession(openOf({ model: 'model-a' }))
		if ('refusal' in session) throw new Error(session.line)
		await session.prompt({ text: 'one', from: 'runner' })
		expect(session.observation()).toMatchObject({
			servedModels: [],
			tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: 100 },
		})
	})

	it('E-3: context over the budget mid-turn -> cancel sent, outcome budget, partial, peak recorded; the next turn is still sent', async () => {
		const script = scriptOf({
			turns: [
				turnOf({
					steps: [
						{ kind: 'usage', used: 1500, size: 2000 },
						{ kind: 'pause', milliseconds: 600 },
					],
				}),
				turnOf({
					steps: [{ kind: 'usage', used: 600, size: 2000 }],
					end: resultEndOf({ usage: SECOND_USAGE }),
				}),
			],
		})
		const { fake, session } = await openedOf({
			kit,
			script,
			open: { ...openOf(), budget: { maxContextTokens: 1000, maxTotalTokens: 8_000_000 } },
		})
		const outcome = await session.prompt({ text: 'one', from: 'runner' })
		const afterTurn = {
			cancels: requestsOf({ fake, method: 'session/cancel' }).length,
			outcome,
			observation: session.observation(),
		}
		// maxContextTokens bounds a single turn: the session's earlier peak never refuses a later turn
		const next = await session.prompt({ text: 'two', from: 'runner' })
		expect({ afterTurn, next, sent: promptTextsOf(fake) }).toMatchObject({
			afterTurn: {
				cancels: 1,
				outcome: { kind: 'budget', stoppedBy: 'runner', limit: 'maxContextTokens' },
				observation: { partial: true, peakContext: { used: 1500, size: 2000 } },
			},
			next: ENDED,
			sent: ['one', 'two'],
		})
	})

	it('E-4: a result taking the total over budget -> kept; the next prompt budget, unsent, events around it', async () => {
		const script = scriptOf({ turns: [turnOf({ end: resultEndOf({ usage: FIRST_USAGE }) })] })
		const { fake, session } = await openedOf({
			kit,
			script,
			open: { ...openOf(), budget: { maxContextTokens: 180_000, maxTotalTokens: 50 } },
		})
		const events: RunnerEvent[] = []
		session.subscribe({ listener: (event) => events.push(event) })
		const first = await session.prompt({ text: 'one', from: 'runner' })
		const second = await session.prompt({ text: 'two', from: 'runner' })
		expect({
			first,
			second,
			sent: promptTextsOf(fake),
			events: events.map(summaryOf).filter((line) => line.startsWith('prompt-')),
		}).toEqual({
			first: ENDED,
			second: { kind: 'budget', stoppedBy: 'runner', limit: 'maxTotalTokens' },
			sent: ['one'],
			events: [
				'prompt-started:runner',
				'prompt-ended:ended',
				'prompt-started:runner',
				'prompt-ended:budget',
			],
		})
	})

	it('E-5: exit mid-turn after one completed prompt -> tokens of the completed prompt, partial, exit set', async () => {
		const script = scriptOf({
			turns: [
				turnOf({ end: resultEndOf({ usage: FIRST_USAGE, models: ['a'] }) }),
				turnOf({ end: { kind: 'exit', code: 3 } }),
			],
		})
		const { connection, session } = await openedOf({ kit, script })
		await session.prompt({ text: 'one', from: 'runner' })
		const outcome = await session.prompt({ text: 'two', from: 'runner' })
		await connection.exited
		expect({ outcome: outcome.kind, observation: session.observation() }).toMatchObject({
			outcome: 'exited',
			observation: {
				tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: 100 },
				partial: true,
				exit: { code: 3 },
			},
		})
	})

	it('durationMs: the injected clock, from the start to the last outcome, not to the moment of reading', async () => {
		const clock = createFakeClock()
		clock.advance(1000)
		const script = scriptOf({ turns: [turnOf({ end: resultEndOf({ usage: FIRST_USAGE }) })] })
		const fake = kit.fakeOf({ script })
		const connection = await kit.start({ fake, clock })
		const session = await connection.openSession(openOf())
		if ('refusal' in session) throw new Error(session.line)
		session.subscribe({
			listener(event) {
				if (event.kind === 'prompt-ended') clock.advance(700)
			},
		})
		await session.prompt({ text: 'one', from: 'runner' })
		clock.advance(9000)
		expect(session.observation().durationMs).toBe(700)
	})
})

describe('a session through the fake agent: a turn without a total counts its input and output', () => {
	it.each<{ name: string; usages: readonly FakeUsage[]; next: PromptOutcome; sent: number }>([
		{
			name: 'no total, input plus output over the limit -> the next prompt refused budget',
			usages: [{ inputTokens: 30, outputTokens: 21 }],
			next: BUDGET_REFUSED,
			sent: 1,
		},
		{
			name: 'no total, input plus output at the limit -> sent',
			usages: [{ inputTokens: 30, outputTokens: 20 }],
			next: ENDED,
			sent: 2,
		},
		{
			name: 'total null -> the same fallback',
			usages: [{ inputTokens: 30, outputTokens: 21, totalTokens: null }],
			next: BUDGET_REFUSED,
			sent: 1,
		},
		{
			name: 'total negative -> the same fallback',
			usages: [{ inputTokens: 30, outputTokens: 21, totalTokens: -1 }],
			next: BUDGET_REFUSED,
			sent: 1,
		},
		{
			name: 'a total of 0 -> counted as 0, never the input plus output',
			usages: [{ inputTokens: 30, outputTokens: 21, totalTokens: 0 }],
			next: ENDED,
			sent: 2,
		},
		{
			name: 'a negative input -> not counted, the output alone over the limit',
			usages: [{ inputTokens: -1, outputTokens: 51 }],
			next: BUDGET_REFUSED,
			sent: 1,
		},
		{
			name: 'only input -> the input',
			usages: [{ inputTokens: 51 }],
			next: BUDGET_REFUSED,
			sent: 1,
		},
		{
			name: 'only output -> the output',
			usages: [{ outputTokens: 51 }],
			next: BUDGET_REFUSED,
			sent: 1,
		},
		{
			name: 'neither a total nor input nor output -> 0, the cache parts not counted',
			usages: [{ cachedReadTokens: 1000, cachedWriteTokens: 1000 }],
			next: ENDED,
			sent: 2,
		},
		{
			name: 'a total -> it alone, never input plus output',
			usages: [{ inputTokens: 100, outputTokens: 100, totalTokens: 10 }],
			next: ENDED,
			sent: 2,
		},
		{
			name: 'a turn with a total then one without -> both counted',
			usages: [{ totalTokens: 30 }, { inputTokens: 11, outputTokens: 10 }],
			next: BUDGET_REFUSED,
			sent: 2,
		},
	])('$name', async ({ usages, next, sent }) => {
		const turns = usages.map((usage) => turnOf({ end: resultEndOf({ usage }) }))
		const { fake, session } = await openedOf({
			kit,
			script: scriptOf({ turns: [...turns, turnOf({})] }),
			open: { ...openOf(), budget: { maxContextTokens: 180_000, maxTotalTokens: 50 } },
		})
		for (const _usage of usages) await session.prompt({ text: 'counted', from: 'runner' })

		const outcome = await session.prompt({ text: 'next', from: 'runner' })

		expect({ outcome, sent: promptTextsOf(fake).length }).toEqual({ outcome: next, sent })
	})
})
