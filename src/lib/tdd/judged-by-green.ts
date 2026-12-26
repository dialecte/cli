/**
 * Whether a green gives a case a verdict: the one rule `tdd green`'s verdicts, its books and the retirement of a moved
 * source through a revised target read.
 */
import { isTargeted } from './select-cases.ts'
import { NOT_RUN_CASE_STATES } from './tdd.constants.ts'

import type { RunCase, TddTargets } from './tdd.types.ts'

/**
 * The case is one the run judges: targeted by the command line, and ran (not skipped); of a file moved with its bytes,
 * run or skipped only at this run (`isSkippedAtThisRun`: skipped though its source does not skip it).
 */
export function isCaseJudgedByGreen(params: {
	testCase: RunCase
	targets: TddTargets
	movedFiles: ReadonlySet<string>
	isSkippedAtThisRun: (testCase: RunCase) => boolean
}): boolean {
	const { testCase, targets, movedFiles } = params
	if (!isTargeted({ testCase, targets })) return false
	if (!movedFiles.has(testCase.file)) return testCase.state !== 'skipped'
	return !NOT_RUN_CASE_STATES.includes(testCase.state) || params.isSkippedAtThisRun(testCase)
}
