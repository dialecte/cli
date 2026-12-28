import { RUN_EXIT_CODES } from './station-run.constants.ts'
import {
	DURATION_DECIMALS,
	PRINT_AGENT_LIMITS,
	RUNNER_AGENT_PREFIX,
} from './station-words.constants.ts'

import type { RunObservation } from '../runner.types.ts'
import type {
	RunnerVocabulary,
	StationPlan,
	StationRunOutcome,
	StationRunResult,
} from './station-run.types.ts'

/** The words of `lot station <lot> start <station>` for a run: its key, executor, tier, settings, session and agent. */
export function stationStartWordsOf(params: {
	plan: StationPlan
	observation: RunObservation
}): readonly string[] {
	const { plan, observation } = params
	return [
		...keyWordsOf({ plan }),
		'--executor',
		'command',
		'--tier',
		observation.askedTier,
		...(observation.setModel === undefined ? [] : ['--model', observation.setModel]),
		...(observation.setEffort === undefined ? [] : ['--effort', observation.setEffort]),
		...(plan.vendor === undefined ? [] : ['--vendor', plan.vendor]),
		'--session',
		observation.sessionId,
		'--agent',
		agentTextOf({ observation }),
	]
}

/** The start words of a run in the agent's print form: no session, the print row and its limits in `--agent`. */
export function printStartWordsOf(params: {
	plan: StationPlan
	agentId: string
}): readonly string[] {
	const { plan, agentId } = params
	const { tier, model, effort } = plan.open.resolved
	return [
		...keyWordsOf({ plan }),
		'--executor',
		'command',
		'--tier',
		tier,
		'--model',
		model,
		...(effort === undefined ? [] : ['--effort', effort]),
		...(plan.vendor === undefined ? [] : ['--vendor', plan.vendor]),
		'--agent',
		`${RUNNER_AGENT_PREFIX} ${agentId}; ${PRINT_AGENT_LIMITS}`,
	]
}

/** The words that key a station: its step or round, and its attempt. */
function keyWordsOf(params: { plan: StationPlan }): readonly string[] {
	const { plan } = params
	return [
		...(plan.step !== null ? ['--step', String(plan.step)] : []),
		...(plan.step === null && plan.round !== null ? ['--round', String(plan.round)] : []),
		...(plan.attempt === null ? [] : ['--attempt', String(plan.attempt)]),
	]
}

/**
 * The words of `lot station <lot> end <station>` for a run: its run id, exit, verdict and result. Who ran it is on the
 * start; what the runner saw is in the end's `runner` record.
 */
export function stationEndWordsOf(params: {
	plan: StationPlan
	run: string
	result: StationRunResult
	vocabulary: RunnerVocabulary
}): readonly string[] {
	const { run, result, vocabulary } = params
	const { observation } = result
	const verdict = endVerdictOf({ result })
	const model = modelOf({ observation, vocabulary })
	const { input, output, cacheRead, cacheWrite, total } = observation.tokens
	const isPartMissing = [input, output, cacheRead, cacheWrite].includes(undefined)
	return [
		'--run',
		run,
		'--exit',
		String(result.exit),
		...(verdict === undefined ? [] : ['--verdict', verdict]),
		...(model === undefined ? [] : ['--model', model]),
		...(input === undefined ? [] : ['--tokens-in', String(input)]),
		...(output === undefined ? [] : ['--tokens-out', String(output)]),
		...(cacheRead === undefined ? [] : ['--tokens-cache-read', String(cacheRead)]),
		...(cacheWrite === undefined ? [] : ['--tokens-cache-write', String(cacheWrite)]),
		...(isPartMissing && total !== undefined ? ['--tokens-total', String(total)] : []),
		...(observation.cost === undefined
			? []
			: [
					'--money',
					observation.cost.amount.toFixed(vocabulary.moneyDecimals),
					observation.cost.currency,
				]),
		'--duration',
		(observation.durationMs / 1000).toFixed(DURATION_DECIMALS),
	]
}

function agentTextOf(params: { observation: RunObservation }): string {
	return `${RUNNER_AGENT_PREFIX} ${params.observation.agentPin}`
}

/** The served models: one as it is, several joined by `+` while the word fits, none left out. */
function modelOf(params: {
	observation: { servedModels: readonly string[] }
	vocabulary: RunnerVocabulary
}): string | undefined {
	const joined = params.observation.servedModels.join('+')
	return joined === '' || joined.length > params.vocabulary.wordLimit ? undefined : joined
}

/** The engine word of a run that did not end well, else the own word the station said. */
export function endVerdictOf(params: { result: StationRunResult }): string | undefined {
	const row = RUN_EXIT_CODES[exitRowOf({ outcome: params.result.outcome })]
	return 'verdict' in row ? row.verdict : params.result.verdict
}

/** The `RUN_EXIT_CODES` row of an outcome. */
export function exitRowOf(params: { outcome: StationRunOutcome }): keyof typeof RUN_EXIT_CODES {
	const { outcome } = params
	if (outcome.kind === 'budget') return 'limit'
	if (outcome.kind !== 'ended') return outcome.kind
	if (outcome.stopReason === 'refusal') return 'refusal'
	return outcome.stopReason === 'end_turn' ? 'ended' : 'limit'
}
