/**
 * The words the runner hands `lot station start` and `lot station end` (M-6a, M-6b). Every word and every code is
 * written out here, never read from the constants under test.
 */
import {
	runObservationOf,
	stationPlanFixtureOf,
	stationRunResultOf,
} from '../__tests__/run-result-fixture.ts'
import { vocabularyFixtureOf } from '../__tests__/station-kit.ts'
import { stationEndWordsOf, stationStartWordsOf } from './station-words.ts'

import { describe, expect, it } from 'vitest'

import type { RunObservation } from '../runner.types.ts'
import type { StationPlan, StationRunResult } from './station-run.types.ts'

const AGENT = 'runner claude-agent-acp@0.118.1'

/** The plan fixture without its vendor: a profile that serves several vendors. */
function plainPlanOf(params: Partial<Omit<StationPlan, 'open' | 'vendor'>>): StationPlan {
	const { vendor: _vendor, ...plan } = stationPlanFixtureOf(params)
	return plan
}

describe('stationStartWordsOf: a plan and its observation -> the start words (M-6a)', () => {
	it.each<{
		name: string
		plan: StationPlan
		observation: RunObservation
		words: string[]
	}>([
		{
			name: 'step 1, attempt 1, an effort and a vendor -> every word',
			plan: stationPlanFixtureOf({ step: 1, attempt: 1 }),
			observation: runObservationOf({ setEffort: 'high' }),
			words: [
				'--step',
				'1',
				'--attempt',
				'1',
				'--executor',
				'command',
				'--tier',
				'standard',
				'--model',
				'sonnet',
				'--effort',
				'high',
				'--vendor',
				'anthropic',
				'--session',
				'session-claude',
				'--agent',
				AGENT,
			],
		},
		{
			name: 'round 2, no attempt, a fast-tier model with no effort option -> no --effort, no --attempt',
			plan: stationPlanFixtureOf({ station: 'reviewer', step: null, round: 2, attempt: null }),
			observation: runObservationOf({ askedTier: 'fast', setModel: 'haiku' }),
			words: [
				'--round',
				'2',
				'--executor',
				'command',
				'--tier',
				'fast',
				'--model',
				'haiku',
				'--vendor',
				'anthropic',
				'--session',
				'session-claude',
				'--agent',
				AGENT,
			],
		},
		{
			name: 'a profile with no single vendor -> no --vendor',
			plan: plainPlanOf({ step: 1, attempt: 1 }),
			observation: runObservationOf({ setEffort: 'high' }),
			words: [
				'--step',
				'1',
				'--attempt',
				'1',
				'--executor',
				'command',
				'--tier',
				'standard',
				'--model',
				'sonnet',
				'--effort',
				'high',
				'--session',
				'session-claude',
				'--agent',
				AGENT,
			],
		},
	])('$name', ({ plan, observation, words }) => {
		expect(stationStartWordsOf({ plan, observation })).toEqual(words)
	})
})

/** The words of an end that ended well on the fixture observation, then the ones a row changes. */
const TOKEN_WORDS = [
	'--tokens-in',
	'100',
	'--tokens-out',
	'20',
	'--tokens-cache-read',
	'3000',
	'--tokens-cache-write',
	'400',
]

/** The words of an end: `exit`, an optional verdict, the model, the tail rows change (money, agent text). */
function endWordsOf(params: {
	exit: number
	verdict?: string
	model?: string
	effort?: string
	money?: string[]
	agent?: string
	duration?: string
}): string[] {
	return [
		'--run',
		'run-1',
		'--exit',
		String(params.exit),
		...(params.verdict === undefined ? [] : ['--verdict', params.verdict]),
		'--session',
		'session-claude',
		...(params.model === undefined ? [] : ['--model', params.model]),
		...(params.effort === undefined ? [] : ['--effort', params.effort]),
		'--tier',
		'standard',
		...TOKEN_WORDS,
		...(params.money ?? ['--money', '0.000000', 'USD']),
		'--duration',
		params.duration ?? '12.345',
		'--agent',
		params.agent ?? AGENT,
	]
}

const ENDED = { kind: 'ended', stopReason: 'end_turn' } as const

describe('stationEndWordsOf: a result -> the end words, never a step, round or attempt (M-6b)', () => {
	it.each<{ name: string; result: Partial<StationRunResult>; words: string[] }>([
		{
			name: 'ended end_turn, no verdict required -> exit 0, no verdict',
			result: { outcome: ENDED, exit: 0 },
			words: endWordsOf({ exit: 0, model: 'sonnet' }),
		},
		{
			name: 'ended end_turn with an own verdict -> exit 0, the word',
			result: { outcome: ENDED, exit: 0, verdict: 'approve', verdictFrom: 'station' },
			words: endWordsOf({ exit: 0, verdict: 'approve', model: 'sonnet' }),
		},
		{
			name: 'no-verdict -> exit 3, failed',
			result: { outcome: { kind: 'no-verdict' }, exit: 3 },
			words: endWordsOf({ exit: 3, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'ended max_tokens -> exit 4, limit',
			result: { outcome: { kind: 'ended', stopReason: 'max_tokens' }, exit: 4 },
			words: endWordsOf({ exit: 4, verdict: 'limit', model: 'sonnet' }),
		},
		{
			name: 'ended max_turn_requests -> exit 4, limit',
			result: { outcome: { kind: 'ended', stopReason: 'max_turn_requests' }, exit: 4 },
			words: endWordsOf({ exit: 4, verdict: 'limit', model: 'sonnet' }),
		},
		{
			name: 'budget -> exit 4, limit',
			result: {
				outcome: { kind: 'budget', stoppedBy: 'runner', limit: 'maxTotalTokens' },
				exit: 4,
			},
			words: endWordsOf({ exit: 4, verdict: 'limit', model: 'sonnet' }),
		},
		{
			name: 'rate-limited -> exit 5, limit',
			result: { outcome: { kind: 'rate-limited' }, exit: 5 },
			words: endWordsOf({ exit: 5, verdict: 'limit', model: 'sonnet' }),
		},
		{
			name: 'ended refusal -> exit 6, failed',
			result: { outcome: { kind: 'ended', stopReason: 'refusal' }, exit: 6 },
			words: endWordsOf({ exit: 6, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'sign-in-needed -> exit 7, failed',
			result: { outcome: { kind: 'sign-in-needed' }, exit: 7 },
			words: endWordsOf({ exit: 7, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'agent-error -> exit 8, failed',
			result: { outcome: { kind: 'agent-error', code: -32603, message: 'boom' }, exit: 8 },
			words: endWordsOf({ exit: 8, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'mode-escaped -> exit 9, failed',
			result: { outcome: { kind: 'mode-escaped', mode: 'acceptEdits' }, exit: 9 },
			words: endWordsOf({ exit: 9, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'cancelled -> exit 10, failed',
			result: { outcome: { kind: 'cancelled' }, exit: 10 },
			words: endWordsOf({ exit: 10, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'stalled -> exit 11, failed',
			result: { outcome: { kind: 'stalled', silentMs: 900_000 }, exit: 11 },
			words: endWordsOf({ exit: 11, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'stopped -> exit 12, failed',
			result: { outcome: { kind: 'stopped', by: 'outside' }, exit: 12 },
			words: endWordsOf({ exit: 12, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'protocol-error -> exit 13, failed',
			result: { outcome: { kind: 'protocol-error', detail: 'bad frame' }, exit: 13 },
			words: endWordsOf({ exit: 13, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'exited -> exit 14, failed',
			result: {
				outcome: { kind: 'exited', exit: { code: 3, signal: null, stderrTail: '' } },
				exit: 14,
			},
			words: endWordsOf({ exit: 14, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'relay-failed -> exit 16, failed',
			result: { outcome: { kind: 'relay-failed', detail: 'listen failed' }, exit: 16 },
			words: endWordsOf({ exit: 16, verdict: 'failed', model: 'sonnet' }),
		},
		{
			name: 'outside-verdict -> exit 17, failed',
			result: { outcome: { kind: 'outside-verdict' }, exit: 17 },
			words: endWordsOf({ exit: 17, verdict: 'failed', model: 'sonnet' }),
		},
	])('$name', ({ result, words }) => {
		expect(
			stationEndWordsOf({
				plan: stationPlanFixtureOf({ attempt: 2 }),
				run: 'run-1',
				result: stationRunResultOf(result),
				vocabulary: vocabularyFixtureOf(),
			}),
		).toEqual(words)
	})
})

/** The observation without its cost. */
function withoutCostOf(observation: RunObservation): RunObservation {
	const { cost: _cost, ...rest } = observation
	return rest
}

describe('stationEndWordsOf: what was observed -> the optional words and their rules (M-6b)', () => {
	it.each<{
		name: string
		observation: RunObservation
		outside?: boolean
		words: string[]
	}>([
		{
			name: 'two served models -> joined with +',
			observation: runObservationOf({ servedModels: ['sonnet', 'haiku'] }),
			words: endWordsOf({ exit: 0, model: 'sonnet+haiku' }),
		},
		{
			name: 'two served models past the 80-character word limit -> no --model',
			observation: runObservationOf({ servedModels: ['a'.repeat(50), 'b'.repeat(50)] }),
			words: endWordsOf({ exit: 0 }),
		},
		{
			name: 'no served model -> no --model, never guessed',
			observation: runObservationOf({ servedModels: [] }),
			words: endWordsOf({ exit: 0 }),
		},
		{
			name: 'a set effort -> --effort after the model',
			observation: runObservationOf({ setEffort: 'high' }),
			words: endWordsOf({ exit: 0, model: 'sonnet', effort: 'high' }),
		},
		{
			name: 'a cost with more than six decimals -> six decimals, never an exponent',
			observation: runObservationOf({ cost: { amount: 0.0123456, currency: 'USD' } }),
			words: endWordsOf({ exit: 0, model: 'sonnet', money: ['--money', '0.012346', 'USD'] }),
		},
		{
			name: 'no cost -> no --money',
			observation: withoutCostOf(runObservationOf()),
			words: endWordsOf({ exit: 0, model: 'sonnet', money: [] }),
		},
		{
			name: 'a whole number of seconds -> three decimals, 12.000',
			observation: runObservationOf({ durationMs: 12000 }),
			words: endWordsOf({ exit: 0, model: 'sonnet', duration: '12.000' }),
		},
		{
			name: 'a partial observation -> `; partial` in the agent text',
			observation: runObservationOf({ partial: true }),
			words: endWordsOf({ exit: 0, model: 'sonnet', agent: `${AGENT}; partial` }),
		},
		{
			name: 'outside prompts, answers and cancels -> counted in the agent text',
			observation: runObservationOf(),
			outside: true,
			words: endWordsOf({
				exit: 0,
				model: 'sonnet',
				agent: `${AGENT}; outside 2 prompts 3 answers 1 cancels`,
			}),
		},
	])('$name', ({ observation, outside, words }) => {
		expect(
			stationEndWordsOf({
				plan: stationPlanFixtureOf(),
				run: 'run-1',
				result: stationRunResultOf({
					observation,
					partial: observation.partial,
					...(outside === true && { outside: { prompts: 2, answers: 3, cancels: 1 } }),
				}),
				vocabulary: vocabularyFixtureOf(),
			}),
		).toEqual(words)
	})
})
