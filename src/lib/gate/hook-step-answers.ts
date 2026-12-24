/**
 * Which of `gate --hook`'s steps a record answers: each step by the newest green record of the committed tree and
 * its lock that ran it as it is now (its step hash), any mode; a scoped step also by a run that checked everything
 * (recorded at the empty tree).
 */
import { stepOriginOf } from '../gate-records/check-records.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { reusedResults } from '../gate-records/record-reuse.ts'
import { findStepAnswer, hashGateStep } from '../gate-records/step-reuse.ts'
import { GATE_HOOK_STEP_REUSED_LINE } from './gate-config.constants.ts'

import type { StepOrigin } from '../gate-records/gate-records.types.ts'
import type { GateStep } from './gate-config.types.ts'
import type { StepResult } from './gate.types.ts'
import type { HookAnswerParams, HookAnswerPlace, HookAnswers } from './hook-gate.types.ts'

/** The hook steps a record answers, in list order, each with the run that really ran it and its line. */
export function answerHookSteps(params: HookAnswerParams): HookAnswers {
	const results: StepResult[] = []
	const origins = new Map<string, StepOrigin>()
	const lines: string[] = []
	for (const step of params.steps) {
		const answer = findHookStepAnswer({ ...params, step })
		if (!answer) continue
		results.push(answer.result)
		origins.set(step.name, answer.origin)
		lines.push(renderStepReusedLine({ step: step.name, origin: answer.origin }))
	}
	return { results, origins, lines }
}

/**
 * The answer of one step: its hash at the hook base, then, for a scoped step, at the empty tree; the result the
 * record holds, and the run that really ran it (the answering step's own origin when it was answered in turn).
 */
function findHookStepAnswer(
	params: HookAnswerParams & { step: GateStep },
): { result: StepResult; origin: StepOrigin } | undefined {
	const { step } = params
	const stepHash = params.stepHashes.get(step.name)
	if (stepHash === undefined) return undefined
	const found =
		findStepAnswer({ ...placeOf(params), stepHash }) ??
		(step.scoped === true
			? findStepAnswer({
					...placeOf(params),
					stepHash: hashGateStep({ root: params.cwd, step, gateBase: params.emptyTree }),
				})
			: undefined)
	if (!found) return undefined
	const { record, recorded } = found
	const [result] = reusedResults({ record: { ...record, steps: [recorded] }, steps: [step] })
	return {
		result,
		origin: recorded.reused ?? stepOriginOf(record),
	}
}

/** What `findStepAnswer` reads, from the hook's place. */
function placeOf(params: HookAnswerPlace): {
	root: string
	tree: string
	treeKey: HookAnswerPlace['treeKey']
	checkStore?: string
} {
	return {
		root: params.cwd,
		tree: params.tree,
		treeKey: params.treeKey,
		...(params.checkStore && { checkStore: params.checkStore }),
	}
}

/** `gate --hook: reused {step} from {mode} {at} (HEAD {head})`, naming the run that really ran the step. */
function renderStepReusedLine(params: { step: string; origin: StepOrigin }): string {
	const { step, origin } = params
	return GATE_HOOK_STEP_REUSED_LINE.replace('{step}', step)
		.replace('{mode}', origin.mode ?? '')
		.replace('{at}', origin.at)
		.replace('{head}', origin.head.slice(0, SHORT_SHA_LENGTH))
}
