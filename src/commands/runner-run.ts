import { outcomeTextOf } from '../factory/runner/station/outcome-text.ts'
import { runStation } from '../factory/runner/station/run-station.ts'
import { isStationRefusal } from '../factory/runner/station/station-refusal.ts'
import { DURATION_DECIMALS } from '../factory/runner/station/station-words.constants.ts'
import { endVerdictOf } from '../factory/runner/station/station-words.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { jsonOf, printLines, textOf } from '../lib/print/print.ts'
import { printSafeJsonOf, refusedOf, subjectOf } from './runner-render.ts'
import { RUNNER_LINES } from './runner.constants.ts'

import type { RunnerRun } from '../factory/json-schema/generated/runner.schema.generated.ts'
import type { RunObservation } from '../factory/runner/runner.types.ts'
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

/** A reader of the printed lines that went away: the line is lost, the run is not. */
function ignoreGoneReader(): void {}

/**
 * Keeps an error of standard output or standard error from ending the process while a run lasts (a closed pipe): a
 * process that dies there leaves its start with no end. Attached once, and kept: a late error may follow the last line.
 */
function outliveGoneReaders(): void {
	for (const stream of [process.stdout, process.stderr]) {
		if (!stream.listeners('error').includes(ignoreGoneReader)) stream.on('error', ignoreGoneReader)
	}
}

/** The observation of a run on the agent; the print form's is not said yet. */
function acpObservationOf(report: StationRunReport): RunObservation {
	const { observation } = report.result
	if ('via' in observation) throw new Error('the lines of a print run are not written yet')
	return observation
}

/** The line of an ended run. */
function endedLineOf(params: { report: StationRunReport; deps: RunnerDeps }): string {
	const { report, deps } = params
	const { plan, run, result } = report
	const observation = acpObservationOf(report)
	return fillMessage({
		template: RUNNER_LINES.ended,
		values: {
			subject: subjectOf(plan),
			verdict: endVerdictOf({ result }) ?? RUNNER_LINES.noVerdict,
			exit: String(result.exit),
			reason: deps.vocabulary.escape(outcomeTextOf({ outcome: result.outcome })),
			run,
			tokens: String(deps.vocabulary.tokenTotal(observation.tokens)),
			exactness: result.partial ? RUNNER_LINES.partial : RUNNER_LINES.exact,
			model:
				observation.servedModels.length === 0
					? RUNNER_LINES.unknownModel
					: observation.servedModels.join('+'),
			seconds: (observation.durationMs / 1000).toFixed(DURATION_DECIMALS),
		},
	})
}

/** The `--json` object of an ended run. */
function runObjectOf(report: StationRunReport): RunnerRun {
	const { plan, run, sessionId, result } = report
	const observation = acpObservationOf(report)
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
		agentPin: observation.agentPin,
		outcome: result.outcome,
		exit: result.exit,
		...(result.verdict !== undefined && { verdict: result.verdict }),
		...(result.verdictFrom !== undefined && { verdictFrom: result.verdictFrom }),
		partial: result.partial,
		observation: { via: 'acp', ...observation },
		outside: result.outside,
	}
}

/**
 * `runner run <lot>`: exit 0 for a station that ended 0, 1 for a failure outcome or an end the lot refused (its lines
 * after the ended one), 2 for a refusal. With `--json` the started, watch and held lines go to standard error, so
 * standard output stays one object.
 */
export async function runVerb(params: RunnerCall): Promise<CommandResult> {
	const { words, json, cwd, deps } = params
	const [lot = ''] = words
	// with --json standard output holds the one object: the human lines go to standard error
	const say: RunnerDeps['out'] = json
		? (line) => printLines({ stream: 'stderr', lines: [line] })
		: deps.out
	outliveGoneReaders()
	const report = await runStation({
		lot,
		cwd,
		deps: { ...deps, out: say },
		onStarted: (started) => sayStarted({ started, say }),
	})
	if (isStationRefusal(report)) return refusedOf({ refusal: report, json })
	if (report.endRefused !== undefined) {
		// the report goes out before the refusal, which takes the result's place
		const said = json
			? printSafeJsonOf({ value: runObjectOf(report), indent: 2 })
			: [endedLineOf({ report, deps })]
		for (const line of said) deps.out(line)
		return { exitCode: 1, output: textOf(report.endRefused) }
	}
	const output = json ? jsonOf(runObjectOf(report), 2) : textOf([endedLineOf({ report, deps })])
	if (report.result.exit === 0) return { exitCode: 0, output }
	return { exitCode: 1, output, answer: true }
}
