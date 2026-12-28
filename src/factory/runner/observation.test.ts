/**
 * The observation and the run budget (design SO4-A section 4): tokens summed part by part from the prompt results'
 * `usage` only, the peak context and the cost from the usage updates, the served models from the profile's reader, a
 * turn without a result marked partial; the limits a run is over. Both functions are pure and table-driven; the cases
 * through the fake agent are in `observation-session.test.ts`.
 */
import { FIRST_USAGE, SECOND_USAGE, SUMMED_TOKENS, resultOf } from './__tests__/usage-kit.ts'
import { budgetVerdictOf, observationOf } from './observation.ts'
import { PROFILES } from './profiles/profiles.constants.ts'

import { describe, expect, it } from 'vitest'

import type { ObservationIdentity, PromptRecord } from './observation.types.ts'
import type { PromptOutcome, RunBudget, RunObservation } from './runner.types.ts'

const ENDED: PromptOutcome = { kind: 'ended', stopReason: 'end_turn' }
const IDENTITY: ObservationIdentity = {
	askedTier: 'standard',
	agentPin: 'agent-a@1.2.3',
	protocolVersion: 1,
	sessionId: 'session-a',
	how: 'new',
	setModel: 'model-b',
	mode: 'default',
}
const EXIT = { code: 3, signal: null, stderrTail: '' }

const TWO_RESULTS: readonly PromptRecord[] = [
	{ outcome: ENDED, result: resultOf({ usage: FIRST_USAGE, models: ['a'] }) },
	{ outcome: ENDED, result: resultOf({ usage: SECOND_USAGE, models: ['a', 'b'] }) },
]

describe('observationOf: what the protocol carried -> one observation', () => {
	it.each<{
		name: string
		records: readonly PromptRecord[]
		updates?: Parameters<typeof observationOf>[0]['updates']
		running?: boolean
		exit?: typeof EXIT
		prompts: number
		expected: Partial<RunObservation>
	}>([
		{
			name: 'two results, three updates -> parts summed, models unioned, the largest context, the last cost',
			records: TWO_RESULTS,
			updates: [
				{ used: 500, size: 1000, cost: { amount: 0.5, currency: 'USD' } },
				{ used: 900, size: 1000, cost: { amount: 1.5, currency: 'USD' } },
				{ used: 300, size: 1000 },
			],
			prompts: 2,
			expected: {
				tokens: SUMMED_TOKENS,
				servedModels: ['a', 'b'],
				peakContext: { used: 900, size: 1000 },
				cost: { amount: 1.5, currency: 'USD' },
				outcomes: [ENDED, ENDED],
				partial: false,
			},
		},
		{
			name: 'a prompt that exited without a result -> the completed one only, partial, exit kept',
			records: [TWO_RESULTS[0], { outcome: { kind: 'exited', exit: EXIT } }],
			exit: EXIT,
			prompts: 2,
			expected: {
				tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: 100 },
				servedModels: ['a'],
				outcomes: [ENDED, { kind: 'exited', exit: EXIT }],
				exit: EXIT,
				partial: true,
			},
		},
		{
			name: 'a budget outcome without a result -> partial, tokens and served models of the others',
			records: [
				TWO_RESULTS[0],
				{ outcome: { kind: 'budget', stoppedBy: 'runner', limit: 'maxContextTokens' } },
			],
			updates: [{ used: 1500, size: 2000 }],
			prompts: 2,
			expected: {
				tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: 100 },
				servedModels: ['a'],
				peakContext: { used: 1500, size: 2000 },
				outcomes: [ENDED, { kind: 'budget', stoppedBy: 'runner', limit: 'maxContextTokens' }],
				partial: true,
			},
		},
		{
			name: 'a cancelled turn whose result carries usage -> counted, not partial',
			records: [
				{
					outcome: { kind: 'cancelled' },
					result: resultOf({ usage: SECOND_USAGE, stopReason: 'cancelled' }),
				},
			],
			prompts: 1,
			expected: {
				tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4, total: 10 },
				outcomes: [{ kind: 'cancelled' }],
				partial: false,
			},
		},
		{
			name: 'a cancelled turn without a result -> partial, no tokens',
			records: [{ outcome: { kind: 'cancelled' } }],
			prompts: 1,
			expected: { tokens: {}, outcomes: [{ kind: 'cancelled' }], partial: true },
		},
		{
			name: 'a prompt in flight -> partial, the completed result counted',
			records: [TWO_RESULTS[0]],
			running: true,
			prompts: 2,
			expected: {
				tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: 100 },
				servedModels: ['a'],
				outcomes: [ENDED],
				partial: true,
			},
		},
		{
			name: 'a protocol-error prompt without a result -> partial',
			records: [{ outcome: { kind: 'protocol-error', detail: 'bad line' } }],
			prompts: 1,
			expected: {
				tokens: {},
				outcomes: [{ kind: 'protocol-error', detail: 'bad line' }],
				partial: true,
			},
		},
		{
			name: 'an agent-error prompt without a result -> partial',
			records: [{ outcome: { kind: 'agent-error', code: -32603, message: 'failed' } }],
			prompts: 1,
			expected: {
				tokens: {},
				outcomes: [{ kind: 'agent-error', code: -32603, message: 'failed' }],
				partial: true,
			},
		},
		{
			name: 'a cancelled turn whose result has no usage -> partial, no tokens',
			records: [{ outcome: { kind: 'cancelled' }, result: resultOf({ stopReason: 'cancelled' }) }],
			prompts: 1,
			expected: { tokens: {}, outcomes: [{ kind: 'cancelled' }], partial: true },
		},
		{
			name: 'a result missing usage parts -> the missing parts absent, partial',
			records: [
				{ outcome: ENDED, result: resultOf({ usage: { inputTokens: 5, totalTokens: 5 } }) },
			],
			prompts: 1,
			expected: {
				tokens: { input: 5, total: 5 },
				outcomes: [ENDED],
				partial: true,
			},
		},
	])('$name', ({ records, updates, running, exit, prompts, expected }) => {
		const observation = observationOf({
			identity: IDENTITY,
			profile: PROFILES['claude-code'],
			prompts,
			records,
			updates: updates ?? [],
			running: running ?? false,
			exit,
			durationMs: 42,
		})
		expect(observation).toEqual({
			...IDENTITY,
			servedModels: [],
			prompts,
			outcomes: [],
			durationMs: 42,
			partial: false,
			...expected,
		})
	})
})

/** A whole turn without its cache write: the parts it reports. */
const NO_WRITE = { inputTokens: 1, outputTokens: 2, cachedReadTokens: 3, totalTokens: 10 }
const { inputTokens: _input, ...NO_INPUT } = SECOND_USAGE
const { totalTokens: _total, ...NO_TOTAL } = SECOND_USAGE
/** The sums of both turns when the second does not report its input. */
const BUT_SECOND_INPUT = { ...SUMMED_TOKENS, input: 10 }

describe('observationOf: a part a turn leaves out or garbles -> partial, the sum without it', () => {
	it.each<{
		name: string
		usages: readonly Record<string, unknown>[]
		tokens: Partial<typeof SUMMED_TOKENS>
		partial: boolean
	}>([
		{
			name: 'input left out',
			usages: [FIRST_USAGE, NO_INPUT],
			tokens: BUT_SECOND_INPUT,
			partial: true,
		},
		{
			name: 'output null',
			usages: [FIRST_USAGE, { ...SECOND_USAGE, outputTokens: null }],
			tokens: { ...SUMMED_TOKENS, output: 20 },
			partial: true,
		},
		{
			name: 'cache read negative',
			usages: [FIRST_USAGE, { ...SECOND_USAGE, cachedReadTokens: -3 }],
			tokens: { ...SUMMED_TOKENS, cacheRead: 30 },
			partial: true,
		},
		{
			name: 'cache write a string',
			usages: [FIRST_USAGE, { ...SECOND_USAGE, cachedWriteTokens: '4' }],
			tokens: { ...SUMMED_TOKENS, cacheWrite: 40 },
			partial: true,
		},
		{
			name: 'input not finite',
			usages: [FIRST_USAGE, { ...SECOND_USAGE, inputTokens: Number.POSITIVE_INFINITY }],
			tokens: BUT_SECOND_INPUT,
			partial: true,
		},
		{
			name: 'total left out',
			usages: [FIRST_USAGE, NO_TOTAL],
			tokens: { ...SUMMED_TOKENS, total: 100 },
			partial: true,
		},
		{
			name: 'a part no turn reports -> absent',
			usages: [NO_WRITE, NO_WRITE],
			tokens: { input: 2, output: 4, cacheRead: 6, total: 20 },
			partial: true,
		},
		{
			name: 'no part reported at all -> every part absent',
			usages: [{}],
			tokens: {},
			partial: true,
		},
		{
			name: 'a reported zero -> held, not partial',
			usages: [{ ...SECOND_USAGE, cachedWriteTokens: 0 }],
			tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 0, total: 10 },
			partial: false,
		},
	])('$name', ({ usages, tokens, partial }) => {
		const observation = observationOf({
			identity: IDENTITY,
			profile: PROFILES['claude-code'],
			prompts: usages.length,
			records: usages.map((usage) => ({ outcome: ENDED, result: resultOf({ usage }) })),
			updates: [],
			running: false,
			durationMs: 42,
		})
		expect({ tokens: observation.tokens, partial: observation.partial }).toEqual({
			tokens,
			partial,
		})
	})
})

describe('budgetVerdictOf: the limits a run is over', () => {
	const budget: RunBudget = { maxContextTokens: 1000, maxTotalTokens: 5000 }
	it.each<{
		name: string
		context?: { used: number }
		totalTokens: number
		over: readonly (keyof RunBudget)[]
	}>([
		{ name: 'below both', context: { used: 999 }, totalTokens: 4999, over: [] },
		{
			name: 'exactly at both limits is within',
			context: { used: 1000 },
			totalTokens: 5000,
			over: [],
		},
		{ name: 'no context seen yet', totalTokens: 0, over: [] },
		{
			name: 'context over',
			context: { used: 1001 },
			totalTokens: 10,
			over: ['maxContextTokens'],
		},
		{ name: 'total over', context: { used: 10 }, totalTokens: 5001, over: ['maxTotalTokens'] },
		{
			name: 'both over: context first',
			context: { used: 1001 },
			totalTokens: 5001,
			over: ['maxContextTokens', 'maxTotalTokens'],
		},
	])('$name -> $over', ({ context, totalTokens, over }) => {
		expect(budgetVerdictOf({ budget, totalTokens, context })).toEqual(over)
	})
})
