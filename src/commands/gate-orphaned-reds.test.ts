/**
 * The gate's tdd step over a lot holding a red whose case left its file (an orphaned red): it refuses what `tdd green`
 * refuses, with green's own `refused` line and a reason segment; a retired red, a red still in its file, a renamed and
 * moved red and a skipped case read as before.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import {
	CANNOT_LIST_LABEL,
	P2_BROKEN_CONFIG,
	UNFROZEN_REASON_PREFIX,
	VITEST_CONFIG_FILE,
} from '../../test/case-listing-failure.constants.ts'
import { breakRedFile, redInBrokenFileLotOf } from '../../test/case-listing-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import {
	A4_RENAMED_LABEL,
	A4_SKIPPED_CALL,
	C_LABEL,
	EDITED_AFTER_RED,
	GONE_FILE_REASON,
	OUTSIDE_HELPER_FILE,
	OUTSIDE_HELPER_TEXT,
} from '../../test/orphaned-reds-lot.constants.ts'
import {
	baseCaseRedLotOf,
	dropA4AndFreeze,
	dropBaseCase,
	gateStepOf,
	leftFileLineOf,
	movedGreenLotOf,
	refusedOfCase,
	orphanedReasonOf,
	redInF,
	refusedLineOf,
	refusedLinesOf,
} from '../../test/orphaned-reds-lot.ts'
import { A4_LABEL, RETIRE_FILE, SUM_CALL } from '../../test/retire-lot.constants.ts'
import { putBackA4, retireByHand, retireTestOf, strandedLotOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { linesOf } from '../lib/print/print.ts'
import { GREEN_BALANCE_DETAILS } from '../lib/tdd/green-books.constants.ts'
import { TDD_NEXT_STEPS } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GateStepRead } from '../../test/orphaned-reds-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** Whether `line` is printed by the step, before its next-steps line. */
function isBeforeNextSteps(params: { step: GateStepRead; line: string }): boolean {
	const at = params.step.lines.indexOf(params.line)
	return at !== -1 && at < params.step.lines.indexOf(TDD_NEXT_STEPS)
}

/** The labels of the gate's case lines holding `label` and the refused lines naming it. */
function seenOf(params: { step: GateStepRead; label: string }) {
	return {
		status: params.step.status,
		refused: refusedLinesOf(params.step.lines).filter((line) => line.includes(params.label)),
		caseLines: params.step.lines.filter(
			(line) => !line.startsWith('refused') && line.includes(params.label),
		),
	}
}

describe(
	'the gate tdd step over a red whose case left its file',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('O-1: A4 red, renamed A4b and accepted, no retirement → failed, the refused line of A4 and the reason segment', async () => {
			const stranded = await strandedLotOf({ accepted: true })

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				refused: refusedLinesOf(step.lines),
				reasonSegment: step.reason?.includes(`; ${orphanedReasonOf(1)}`),
				refusedBeforeNextSteps: isBeforeNextSteps({ step, line: leftFileLineOf(A4_LABEL) }),
			}).toEqual({
				status: 'failed',
				refused: [leftFileLineOf(A4_LABEL)],
				reasonSegment: true,
				refusedBeforeNextSteps: true,
			})
		})

		it('O-3: O-1, then A4 retired by hand → passed, A4 in no line', async () => {
			const stranded = await strandedLotOf({ accepted: true })
			retireByHand({ stranded })

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				refused: refusedLinesOf(step.lines),
				a4Lines: step.lines.filter((line) => line.includes(A4_LABEL)),
			}).toEqual({ status: 'passed', refused: [], a4Lines: [] })
		})

		it('O-4: A4 retired, a new A4 red after the cut, dropped again → failed, one A4 left-file line', async () => {
			const stranded = await strandedLotOf({ accepted: true })
			retireByHand({ stranded })
			await putBackA4({ stranded })
			await dropA4AndFreeze({ stranded })

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({ status: step.status, refused: refusedLinesOf(step.lines) }).toEqual({
				status: 'failed',
				refused: [leftFileLineOf(A4_LABEL)],
			})
		})

		it('O-7: A4 red and still in its file, no green → failed, the red case line, no refused line of A4', async () => {
			const stranded = await redInF()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect(seenOf({ step, label: A4_LABEL })).toEqual({
				status: 'failed',
				refused: [],
				caseLines: [`red  ${A4_LABEL}`],
			})
		})

		it('O-8: A4 renamed with its body kept, moved, its red carried, green → passed, no refused line', async () => {
			const stranded = await movedGreenLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				refused: refusedLinesOf(step.lines),
				renamed: step.lines.filter(
					(line) => line.startsWith('refused') && line.includes(A4_RENAMED_LABEL),
				),
			}).toEqual({ status: 'passed', refused: [], renamed: [] })
		})

		it('O-9: O-1 plus a test helper added outside tdd red → the unfrozen reason, the A4 refused line before the next steps', async () => {
			const stranded = await strandedLotOf({ accepted: true })
			writeFiles({
				root: stranded.lot.worktree,
				files: { [OUTSIDE_HELPER_FILE]: OUTSIDE_HELPER_TEXT },
			})

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				reason: step.reason,
				refusedBeforeNextSteps: isBeforeNextSteps({ step, line: leftFileLineOf(A4_LABEL) }),
			}).toEqual({
				status: 'failed',
				reason: `${UNFROZEN_REASON_PREFIX}${OUTSIDE_HELPER_FILE}`,
				refusedBeforeNextSteps: true,
			})
		})

		it('O-10: A4 red, then written .skip → failed on its case line, no refused line of A4', async () => {
			const stranded = await redInF()
			writeFiles({
				root: stranded.lot.worktree,
				files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_SKIPPED_CALL]) },
			})

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				refused: refusedLinesOf(step.lines).filter((line) => line.includes(A4_LABEL)),
				caseLines: step.lines.filter(
					(line) => !line.startsWith('refused') && line.includes(A4_LABEL),
				),
			}).toEqual({
				status: 'failed',
				refused: [],
				caseLines: [`${EDITED_AFTER_RED}  ${A4_LABEL}`],
			})
		})
	},
)

describe(
	'the gate tdd step over a base case red in the lot, then deleted from its file',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('O-11: base case C red, then deleted from F, F keeping other cases → failed, refused C left-file', async () => {
			const stranded = await baseCaseRedLotOf()
			await dropBaseCase({ stranded })

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({ status: step.status, refused: refusedLinesOf(step.lines) }).toEqual({
				status: 'failed',
				refused: [leftFileLineOf(C_LABEL)],
			})
		})

		it('O-11b: O-11 with a lot gone <F> entry → failed, refused C left-file', async () => {
			const stranded = await baseCaseRedLotOf()
			await lotCommand({
				cwd: stranded.lot.worktree,
				argv: ['gone', RETIRE_FILE, GONE_FILE_REASON],
			})
			await dropBaseCase({ stranded })

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({ status: step.status, refused: refusedLinesOf(step.lines) }).toEqual({
				status: 'failed',
				refused: [leftFileLineOf(C_LABEL)],
			})
		})
	},
)

/** The refused lines naming A4 (in any project) of a gate step and of a green run, for the same tree. */
function refusedOfA4({ lines }: { lines: readonly string[] }): string[] {
	return refusedLinesOf(lines).filter((line) => line.includes(A4_LABEL))
}

describe(
	'the gate tdd step and tdd green over the same tree',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('A-1: the stranded lot of O-1 → the gate prints the refused lines tdd green prints', async () => {
			const stranded = await strandedLotOf({ accepted: true })
			const step = await gateStepOf({ root: stranded.lot.worktree })
			const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

			expect({
				gate: refusedOfA4({ lines: step.lines }),
				green: refusedOfCase({ output: green.output, label: A4_LABEL }),
			}).toEqual({
				gate: [leftFileLineOf(A4_LABEL)],
				green: [leftFileLineOf(A4_LABEL)],
			})
		})

		it('A-2: A4 red in F, F then no longer parsing (red never froze it again) → the gate prints the refused line of A4 green prints', async () => {
			const stranded = await redInBrokenFileLotOf({ twoProjects: false })
			breakRedFile({ stranded })
			const step = await gateStepOf({ root: stranded.lot.worktree })
			const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

			const greenLines = refusedOfCase({ output: green.output, label: A4_LABEL })
			expect({ gate: refusedOfA4({ lines: step.lines }), green: greenLines }).toEqual({
				gate: greenLines,
				green: [refusedLineOf({ label: A4_LABEL, detail: GREEN_BALANCE_DETAILS['file-changed'] })],
			})
		})

		it('A-3: A4 red in both projects, F failing to load in p2 only → the gate names F as not listed and prints the refused lines green prints', async () => {
			const stranded = await redInBrokenFileLotOf({ twoProjects: true })
			writeFiles({
				root: stranded.lot.worktree,
				files: { [VITEST_CONFIG_FILE]: P2_BROKEN_CONFIG },
			})
			const step = await gateStepOf({ root: stranded.lot.worktree })
			const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

			const greenLines = refusedLinesOf(linesOf(green.output)).filter((line) =>
				line.includes(A4_LABEL),
			)
			expect({
				cannotList: step.lines.some((line) =>
					line.startsWith(`${CANNOT_LIST_LABEL}  ${RETIRE_FILE}`),
				),
				gate: refusedOfA4({ lines: step.lines }),
				green: greenLines,
			}).toEqual({
				cannotList: true,
				gate: greenLines,
				green: ['p1', 'p2'].map((project) =>
					refusedLineOf({
						label: `${A4_LABEL} [${project}]`,
						detail: GREEN_BALANCE_DETAILS['not-run'],
					}),
				),
			})
		})
	},
)
