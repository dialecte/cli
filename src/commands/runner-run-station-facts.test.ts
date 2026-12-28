/**
 * A reported fact the lot's station words refuse: the end is still written with the verdict, without that fact, and one
 * line says it was left out. The station verb is the real one, so its own field rules judge the end.
 */
import { createSystemClock } from '../lib/progress/system-clock.ts'
import { startAndEndOf, withStationCase } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { FakeTurn, FakeUsage } from '../factory/runner/__tests__/fake-acp-script.types.ts'
import type { Clock } from '../factory/runner/runner.types.ts'

const VERDICT_CHUNK = { kind: 'chunk' as const, text: 'verdict: approve' }

/** A turn that says its verdict and reports a cost, four token counts and a served model, each good unless given. */
function factTurnOf(
	facts: {
		cost?: { amount: number; currency: string }
		inputTokens?: number | null
		totalTokens?: number
		/** Replaces the whole usage. */
		usage?: FakeUsage
		model?: string
	} = {},
): FakeTurn {
	const { cost = { amount: 0.25, currency: 'USD' }, model = 'model-a' } = facts
	const { inputTokens = 1, totalTokens = 10 } = facts
	const usage = facts.usage ?? {
		inputTokens,
		outputTokens: 2,
		cachedReadTokens: 3,
		cachedWriteTokens: 4,
		totalTokens,
	}
	return {
		steps: [{ kind: 'usage', used: 10, size: 100, cost }, VERDICT_CHUNK],
		end: {
			kind: 'result',
			stopReason: 'end_turn',
			usage,
			modelUsage: [{ model, token_count: 1 }],
		},
	}
}

/** A clock whose time goes back a second at every read, as a wall clock set back during a run. */
function steppedBackClock(): Clock {
	const system = createSystemClock()
	let now = system.now()
	return {
		now: () => (now -= 1_000),
		sleep: (milliseconds) => system.sleep(milliseconds),
		setTimeout: (params) => system.setTimeout(params),
		clearTimeout: (timer) => system.clearTimeout(timer),
	}
}

/** The facts of a recorded end: its money, its token counts, its served model and whether it has a duration. */
type KeptFacts = {
	money?: { amount: number; currency: string }
	tokens?: {
		input?: number
		output?: number
		cacheRead?: number
		cacheWrite?: number
		total?: number
	}
	model?: string
	isTimed: boolean
}

const MONEY = { amount: 0.25, currency: 'USD' }
const TOKENS = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 }
const TOKENS_BUT_INPUT = { output: 2, cacheRead: 3, cacheWrite: 4 }
const MODEL = 'model-a'

const BUT_MONEY: KeptFacts = { tokens: TOKENS, model: MODEL, isTimed: true }
const BUT_INPUT: KeptFacts = { money: MONEY, tokens: TOKENS_BUT_INPUT, model: MODEL, isTimed: true }
const BUT_MODEL: KeptFacts = { money: MONEY, tokens: TOKENS, isTimed: true }
const BUT_DURATION: KeptFacts = { money: MONEY, tokens: TOKENS, model: MODEL, isTimed: false }

/** The word by which a line names each fact. */
const FACT_WORDS = {
	money: /cost|money|currency/u,
	tokens: /token/u,
	model: /model/u,
	duration: /duration/u,
}

type FactRow = {
	name: string
	turn: FakeTurn
	clock?: () => Clock
	/** The fact the lot refuses: the only one the line may name; none when nothing is refused. */
	refused?: keyof typeof FACT_WORDS
	/** The whole line the run says, `{run}` standing for its id; read by its fact's word when left out. */
	said?: string
	kept: KeptFacts
}

/** The counts the end holds, one with no value left out. */
function countsOf(tokens: unknown): KeptFacts['tokens'] {
	if (typeof tokens !== 'object' || tokens === null) return undefined
	return Object.fromEntries(Object.entries(tokens).filter(([, count]) => count !== null))
}

/** The part of the end the case reads: the verdict, the exit and the facts kept on it. */
function endReadOf(params: { end: object | undefined }) {
	const end = (params.end ?? {}) as Record<string, unknown>
	return {
		verdict: end.verdict,
		exit: end.exit,
		kept: {
			...(end.money !== undefined && { money: end.money }),
			...(end.tokens !== undefined && { tokens: countsOf(end.tokens) }),
			...(end.model !== undefined && { model: end.model }),
			isTimed: typeof end.duration === 'number',
		},
	}
}

/** The facts `lines` name. */
function namedOf(lines: readonly string[]): string[] {
	const text = lines.join('\n')
	return Object.entries(FACT_WORDS).flatMap(([fact, word]) => (word.test(text) ? [fact] : []))
}

describe('runStation: a reported fact the lot would refuse -> the end written without it, the fact named', () => {
	it.skipIf(process.platform === 'win32').each<FactRow>([
		{
			name: 'a negative cost -> the end without money, the cost named',
			turn: factTurnOf({ cost: { amount: -0.01, currency: 'USD' } }),
			refused: 'money',
			kept: BUT_MONEY,
		},
		{
			name: 'a cost of 1e21 -> the end without money, the cost named',
			turn: factTurnOf({ cost: { amount: 1e21, currency: 'USD' } }),
			refused: 'money',
			kept: BUT_MONEY,
		},
		{
			name: 'an empty currency -> the end without money, the cost named',
			turn: factTurnOf({ cost: { amount: 0.01, currency: '' } }),
			refused: 'money',
			kept: BUT_MONEY,
		},
		{
			name: 'a currency of two words -> the end without money, the cost named',
			turn: factTurnOf({ cost: { amount: 0.01, currency: 'US Dollar' } }),
			refused: 'money',
			kept: BUT_MONEY,
		},
		{
			name: 'fractional input tokens -> the end without that count, the tokens named',
			turn: factTurnOf({ inputTokens: 1.5 }),
			refused: 'tokens',
			kept: BUT_INPUT,
		},
		{
			name: 'negative input tokens -> not reported: the end without that count, with the total, nothing named',
			turn: factTurnOf({ inputTokens: -1 }),
			kept: { ...BUT_INPUT, tokens: { ...TOKENS_BUT_INPUT, total: 10 } },
		},
		{
			name: 'input null and a fractional total -> the end without either, the tokens named',
			turn: factTurnOf({ inputTokens: null, totalTokens: 10.5 }),
			refused: 'tokens',
			said: 'runner: left out of the end of run {run}, as the lot refuses the value: tokens total',
			kept: BUT_INPUT,
		},
		{
			name: 'a control character in the served model -> the end without the model, the model named',
			turn: factTurnOf({ model: 'model\u0007bell' }),
			refused: 'model',
			kept: BUT_MODEL,
		},
		{
			name: 'a clock set back during the run -> the end without a duration, the duration named',
			turn: factTurnOf(),
			clock: steppedBackClock,
			refused: 'duration',
			kept: BUT_DURATION,
		},
	])(
		'$name',
		async ({ turn, clock, refused, said, kept }) => {
			await withStationCase({
				station: 'reviewer',
				round: 1,
				script: { turns: [turn] },
				deps: () => (clock === undefined ? {} : { clock: clock() }),
				check: async (run) => {
					const report = await run.running

					const { end } = startAndEndOf(run.recorded())
					const told = run.lines.filter((line) => line.includes('left out'))
					expect({
						...endReadOf({ end }),
						isRefused: 'endRefused' in report,
						told: told.length,
						named: namedOf(told),
						...(said !== undefined && { said: told }),
					}).toEqual({
						verdict: 'approve',
						exit: 0,
						kept,
						isRefused: false,
						told: refused === undefined ? 0 : 1,
						named: refused === undefined ? [] : [refused],
						...(said !== undefined && { said: [said.replace('{run}', String(end?.run))] }),
					})
				},
			})
		},
		60_000,
	)
})

describe('runStation: a token count the lot would refuse -> the runner record still states what the turns gave', () => {
	it.skipIf(process.platform === 'win32')(
		'W-4: fractional input tokens -> the end without tokens.input, its runner outside all 0 and exact',
		async () => {
			await withStationCase({
				station: 'reviewer',
				round: 1,
				script: { turns: [factTurnOf({ inputTokens: 1.5 })] },
				check: async (run) => {
					await run.running

					const { end } = startAndEndOf(run.recorded())
					expect({ tokens: countsOf(end?.tokens), runner: end?.runner }).toEqual({
						tokens: TOKENS_BUT_INPUT,
						runner: expect.objectContaining({
							outside: { prompts: 0, answers: 0, cancels: 0 },
							tokenExactness: 'exact',
						}),
					})
				},
			})
		},
		60_000,
	)
})

describe('runStation: an agent that reports a total only -> an end that reads at least', () => {
	it.skipIf(process.platform === 'win32')(
		'a total and no part -> the end holds the total alone, its runner atLeast',
		async () => {
			await withStationCase({
				station: 'reviewer',
				round: 1,
				script: { turns: [factTurnOf({ usage: { totalTokens: 10 } })] },
				check: async (run) => {
					await run.running

					const { end } = startAndEndOf(run.recorded())
					expect({ tokens: countsOf(end?.tokens), runner: end?.runner }).toEqual({
						tokens: { total: 10 },
						runner: expect.objectContaining({ tokenExactness: 'atLeast' }),
					})
				},
			})
		},
		60_000,
	)
})
