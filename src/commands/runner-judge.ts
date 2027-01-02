/**
 * `dialecte runner judge <kind> <file>`: one judgement of one file, said as it starts and as it ends. The run's counts
 * are recorded; no answer is saved.
 */
import { runJudgement } from '../factory/judgement/run-judgement.ts'
import { isStationRefusal } from '../factory/runner/station/station-refusal.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { outliveGoneReaders, printLines, textOf } from '../lib/print/print.ts'
import { isInterrupted } from '../lib/progress/interrupt-forwarding.ts'
import { judgementDepsOf } from './runner-judge-deps.ts'
import { judgementLinesOf, judgementObjectOf } from './runner-judge-render.ts'
import { FAULT_SEPARATOR, JUDGEMENT_LINES, LINE_BREAK_PATTERN } from './runner-judge.constants.ts'
import { printSafeJsonOf, refusedOf } from './runner-render.ts'
import { RUNNER_LINES } from './runner.constants.ts'

import type { JudgementStarted } from '../factory/judgement/judgement.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { RunnerCall } from './runner.types.ts'

/**
 * Says the started line on standard error, so standard output holds what the run gave; and beside it why the start
 * was not recorded.
 */
function sayJudgementStarted(
	params: JudgementStarted & { vocabulary: RunnerCall['deps']['vocabulary'] },
): void {
	const { kind, observation, notRecorded, vocabulary } = params
	const line = fillMessage({
		template: JUDGEMENT_LINES.started,
		values: {
			kind: kind.name,
			session: observation.sessionId,
			agentPin: observation.agentPin,
			tier: observation.askedTier,
			model: observation.setModel ?? RUNNER_LINES.unsetModel,
		},
	})
	const lost =
		notRecorded === undefined
			? []
			: [
					fillMessage({
						template: JUDGEMENT_LINES.startNotRecorded,
						values: { why: notRecorded.join(FAULT_SEPARATOR) },
					}),
				]
	const escaped = lost.map((text) => vocabulary.escape(text.replace(LINE_BREAK_PATTERN, ' ')))
	printLines({ stream: 'stderr', lines: [line, ...escaped] })
}

/**
 * Exit 0 when an answer was given, also when claims differ; 1 when none was, still on standard output; 2 for a
 * refusal before the start.
 */
export async function judgeVerb(call: RunnerCall): Promise<CommandResult> {
	const { words, json, cwd, deps } = call
	const [kind = '', file = ''] = words

	outliveGoneReaders()
	const report = await runJudgement({
		kind,
		file,
		cwd,
		deps: judgementDepsOf({ cwd, deps }),
		onStarted: function onStarted(started) {
			sayJudgementStarted({ ...started, vocabulary: deps.vocabulary })
		},
	})
	// the signal stops the agent before this process ends by it: nothing is said, and no exit code set, until then
	await isInterrupted()?.handled
	// a judgement has no print form: its refusal names no route to one
	if (isStationRefusal(report)) {
		return refusedOf({ refusal: { refusal: report.refusal, line: report.line }, json })
	}

	const output = textOf(
		json
			? printSafeJsonOf({ value: judgementObjectOf({ report }), indent: 2 })
			: judgementLinesOf({ report, vocabulary: deps.vocabulary }),
	)
	if (report.end.state === 'answered') return { exitCode: 0, output }
	return { exitCode: 1, output, answer: true }
}
