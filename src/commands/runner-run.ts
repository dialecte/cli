import { outcomeTextOf } from '../factory/runner/station/outcome-text.ts'
import { runStation } from '../factory/runner/station/run-station.ts'
import { isStationRefusal } from '../factory/runner/station/station-refusal.ts'
import { DURATION_DECIMALS } from '../factory/runner/station/station-words.constants.ts'
import { endVerdictOf } from '../factory/runner/station/station-words.ts'
import { stationTokenTotal } from '../lib/events/token-totals.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { jsonOf, outliveGoneReaders, printLines, textOf } from '../lib/print/print.ts'
import { printSafeJsonOf, refusedOf, subjectOf } from './runner-render.ts'
import { RUNNER_LINES } from './runner.constants.ts'

import type { RunnerRun } from '../factory/json-schema/generated/runner.schema.generated.ts'
import type {
	RunnerDeps,
	StationRunReport,
	StationStarted,
} from '../factory/runner/station/station-run.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { RunnerCall } from './runner.types.ts'

/** Says the started and watch lines, once the start is recorded and the relay listens. */
function sayStarted(params: { started: StationStarted; say: RunnerDeps['out'] }): void {
	const { plan, run, observation } = params.started
	params.say(
		fillMessage({
			template: RUNNER_LINES.started,
			values: {
				subject: subjectOf(plan),
				run,
				session: observation.sessionId,
				agentPin: observation.agentPin,
				tier: observation.askedTier,
				model: observation.setModel ?? RUNNER_LINES.unsetModel,
			},
		}),
	)
	params.say(
		fillMessage({ template: RUNNER_LINES.watch, values: { session: observation.sessionId } }),
	)
}

/** Says, on standard error, that the run goes on in the print form and why. */
function sayFallback(fallback: { line: string; agentId: string }): void {
	const { line, agentId } = fallback
	const values = { line, id: agentId }
	const notice = fillMessage({ template: RUNNER_LINES.printNotice, values })
	printLines({ stream: 'stderr', lines: [notice] })
}

/** The tokens as the ended line says them: a print run may have reported only some parts, or none. */
function tokenWordOf(params: {
	observation: StationRunReport['result']['observation']
	deps: RunnerDeps
}): string {
	const { observation, deps } = params
	if (!('via' in observation)) return String(deps.vocabulary.tokenTotal(observation.tokens))
	return String(stationTokenTotal({ tokens: observation.tokens }).value ?? RUNNER_LINES.unknown)
}

/** The line of an ended run; a print run may have reported no token and no model. */
function endedLineOf(params: { report: StationRunReport; deps: RunnerDeps }): string {
	const { report, deps } = params
	const { plan, run, result } = report
	const { observation } = result
	return fillMessage({
		template: RUNNER_LINES.ended,
		values: {
			subject: subjectOf(plan),
			verdict: endVerdictOf({ result }) ?? RUNNER_LINES.noVerdict,
			exit: String(result.exit),
			reason: deps.vocabulary.escape(outcomeTextOf({ outcome: result.outcome })),
			run,
			tokens: tokenWordOf({ observation, deps }),
			exactness: result.partial ? RUNNER_LINES.partial : RUNNER_LINES.exact,
			model:
				observation.servedModels.length === 0
					? RUNNER_LINES.unknown
					: observation.servedModels.join('+'),
			seconds: (observation.durationMs / 1000).toFixed(DURATION_DECIMALS),
		},
	})
}

/** The `--json` object of an ended run. */
function runObjectOf(params: { report: StationRunReport; deps: RunnerDeps }): RunnerRun {
	const { plan, run, sessionId, result } = params.report
	const { observation } = result
	// a print run has no agent session to name its pin: the print row's id stands for it
	const { agentPin, observed } =
		'via' in observation
			? { agentPin: params.deps.rows.print[0]?.id ?? '', observed: observation }
			: { agentPin: observation.agentPin, observed: { via: 'acp' as const, ...observation } }
	return {
		schema: 1,
		kind: 'run',
		lot: plan.lot,
		station: plan.station,
		step: plan.step,
		round: plan.round,
		run,
		via: result.via,
		sessionId,
		agentPin,
		outcome: result.outcome,
		exit: result.exit,
		...(result.verdict !== undefined && { verdict: result.verdict }),
		...(result.verdictFrom !== undefined && { verdictFrom: result.verdictFrom }),
		partial: result.partial,
		observation: observed,
		outside: result.outside,
	}
}

/**
 * `runner run <lot>`: exit 0 for a station that ended 0, 1 for a failure outcome or an end the lot refused (its lines
 * after the ended one), 2 for a refusal. With `--json` the started, watch and held lines go to standard error, so
 * standard output stays one object.
 */
export async function runVerb(params: RunnerCall): Promise<CommandResult> {
	const { words, json, fallback, cwd, deps } = params
	const [lot = ''] = words
	// with --json standard output holds the one object: the human lines go to standard error
	const say: RunnerDeps['out'] = json
		? (line) => printLines({ stream: 'stderr', lines: [line] })
		: deps.out
	outliveGoneReaders()
	const report = await runStation({
		lot,
		cwd,
		fallback,
		deps: { ...deps, out: say },
		onStarted: (started) => sayStarted({ started, say }),
		onFallback: sayFallback,
	})
	if (isStationRefusal(report)) return refusedOf({ refusal: report, json, fallback })
	if (report.endRefused !== undefined) {
		// the report goes out before the refusal, which takes the result's place
		const said = json
			? printSafeJsonOf({ value: runObjectOf({ report, deps }), indent: 2 })
			: [endedLineOf({ report, deps })]
		for (const line of said) deps.out(line)
		return { exitCode: 1, output: textOf(report.endRefused) }
	}
	const output = json
		? jsonOf(runObjectOf({ report, deps }), 2)
		: textOf([endedLineOf({ report, deps })])
	if (report.result.exit === 0) return { exitCode: 0, output }
	return { exitCode: 1, output, answer: true }
}
