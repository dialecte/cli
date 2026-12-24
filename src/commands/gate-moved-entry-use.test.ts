/**
 * The gate's tdd step and `tdd green` over a `lot moved` entry whose `from` holds a red: the entry is in use (its red
 * is not carried: refused, the `lot moved` route named, no `unused moved entry` note), or superseded (the target earned
 * its own red at its current call: no note, no refusal).
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { NEW_LABEL } from '../../test/left-change-lot.constants.ts'
import { expectedRefusalsOf, leftChangeRefusalsOf } from '../../test/left-change-lot.ts'
import { MOVED_TO_LABEL } from '../../test/left-change-moved-lot.constants.ts'
import {
	movedFileCarriedLotOf,
	movedFileCarriedThenChangedLotOf,
	movedFileTargetDeletedLotOf,
	movedFileTargetNeverWrittenLotOf,
	movedNeverCarriedLotOf,
	movedNotNeededLinesOf,
	movedPairedInUseLotOf,
	refusalDetailsOf,
	renamedOwnRedEntryRemovedLotOf,
	renamedOwnRedGreenLotOf,
	renamedOwnRedThenChangedLotOf,
	supersededLineOf,
	supersededLinesOf,
	unusedMovedNotesOf,
} from '../../test/left-change-moved-lot.ts'
import { movedSourceHoldsNoRedLotOf } from '../../test/left-change-moved-uses-lot.ts'
import { A4_RENAMED_LABEL } from '../../test/orphaned-reds-lot.constants.ts'
import { gateStepOf, refusedLinesOf } from '../../test/orphaned-reds-lot.ts'
import { A4_LABEL } from '../../test/retire-lot.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { linesOf } from '../lib/print/print.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const MOVED_ROUTE = 'lot moved'

describe(
	'a moved entry whose from holds a red that nothing carries',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('G-22 / M-3: lot moved A→B, the red carried to B, B then deleted → refused left-change, no unused moved entry note', async () => {
			const stranded = await movedFileTargetDeletedLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				refused: leftChangeRefusalsOf(step.lines),
				notes: unusedMovedNotesOf(step.lines),
			}).toEqual({
				status: 'failed',
				refused: expectedRefusalsOf([NEW_LABEL, MOVED_TO_LABEL]),
				notes: [],
			})
		})

		it('G-22b: lot moved A→B, B never written → refused left-change, no unused moved entry note', async () => {
			const stranded = await movedFileTargetNeverWrittenLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				status: step.status,
				refused: leftChangeRefusalsOf(step.lines),
				notes: unusedMovedNotesOf(step.lines),
			}).toEqual({
				status: 'failed',
				refused: expectedRefusalsOf([NEW_LABEL]),
				notes: [],
			})
		})

		it('M-1: the to listed with its call changed, never carried → the gate prints no unused moved entry note', async () => {
			const stranded = await movedNeverCarriedLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect(unusedMovedNotesOf(step.lines)).toEqual([])
		})

		it('M-1: the same lot → tdd green refuses the from red and names the lot moved route', async () => {
			const stranded = await movedNeverCarriedLotOf()

			const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

			const details = refusalDetailsOf({ lines: linesOf(green.output), label: A4_LABEL })
			expect({
				exitCode: green.exitCode,
				refused: details.length,
				route: details.join('').includes(MOVED_ROUTE),
			}).toEqual({
				exitCode: 1,
				refused: 1,
				route: true,
			})
		})

		it('M-1b: lot moved A→B, the red carried to B, then the B call changed → the flag is stale: no unused moved entry note, tdd green refuses the A red with the lot moved route', async () => {
			const stranded = await movedFileCarriedThenChangedLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })
			const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

			const details = refusalDetailsOf({ lines: linesOf(green.output), label: NEW_LABEL })
			expect({
				notes: unusedMovedNotesOf(step.lines),
				exitCode: green.exitCode,
				refused: details.length,
				route: details.join('').includes(MOVED_ROUTE),
			}).toEqual({ notes: [], exitCode: 1, refused: 1, route: true })
		})

		it('M-8: a paired move (git sees a rename) with a lot moved entry over a from red nothing carries → the gate prints no not-needed advice', async () => {
			const stranded = await movedPairedInUseLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect(movedNotNeededLinesOf(step.lines)).toEqual([])
		})

		it('M-9b: the to earned its own red, its call changed after it → the gate prints no note and refuses the from red with the lot moved route', async () => {
			const stranded = await renamedOwnRedThenChangedLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			const details = refusalDetailsOf({ lines: step.lines, label: A4_LABEL })
			expect({
				notes: unusedMovedNotesOf(step.lines),
				refused: details.length,
				route: details.join('').includes(MOVED_ROUTE),
			}).toEqual({ notes: [], refused: 1, route: true })
		})
	},
)

describe(
	'a moved entry superseded by its target earning its own red',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('M-9: the from red and the to red at its current call, green → the gate prints no unused moved entry note and no refusal, one superseded line', async () => {
			const stranded = await renamedOwnRedGreenLotOf()

			const step = await gateStepOf({ root: stranded.lot.worktree })

			expect({
				notes: unusedMovedNotesOf(step.lines),
				refused: refusedLinesOf(step.lines),
				superseded: supersededLinesOf(step.lines),
			}).toEqual({
				notes: [],
				refused: [],
				superseded: [supersededLineOf({ from: A4_LABEL, to: A4_RENAMED_LABEL })],
			})
		})

		it('M-9: the same lot → tdd status prints the same superseded line', async () => {
			const stranded = await renamedOwnRedGreenLotOf()

			const status = await tddIn({ cwd: stranded.lot.worktree, argv: ['status'] })

			expect(supersededLinesOf(linesOf(status.output))).toEqual([
				supersededLineOf({ from: A4_LABEL, to: A4_RENAMED_LABEL }),
			])
		})

		it('M-6: the gate and tdd status print the same superseded lines for a lot of each of the four uses, and only the gate prints the unused moved entry note', async () => {
			const lots = [
				{ use: 'superseded', stranded: await renamedOwnRedGreenLotOf() },
				{ use: 'in-use', stranded: await movedNeverCarriedLotOf() },
				{ use: 'carries', stranded: await movedFileCarriedLotOf() },
				{ use: 'unused', stranded: await movedSourceHoldsNoRedLotOf() },
			]

			const reads = await Promise.all(
				lots.map(async ({ use, stranded }) => {
					const gate = await gateStepOf({ root: stranded.lot.worktree })
					const status = await tddIn({ cwd: stranded.lot.worktree, argv: ['status'] })
					const statusLines = linesOf(status.output)
					return {
						use,
						superseded: {
							gate: supersededLinesOf(gate.lines),
							status: supersededLinesOf(statusLines),
						},
						notes: {
							gate: unusedMovedNotesOf(gate.lines),
							status: unusedMovedNotesOf(statusLines),
						},
					}
				}),
			)

			const unusedNotes = reads[3]?.notes.gate ?? []
			expect(unusedNotes).toHaveLength(1)
			const supersededLine = supersededLineOf({ from: A4_LABEL, to: A4_RENAMED_LABEL })
			expect(
				reads.map(({ use, superseded, notes }) => ({
					use,
					superseded,
					statusNotes: notes.status,
					notes: notes.gate,
				})),
			).toEqual([
				{
					use: 'superseded',
					superseded: { gate: [supersededLine], status: [supersededLine] },
					statusNotes: [],
					notes: [],
				},
				{ use: 'in-use', superseded: { gate: [], status: [] }, statusNotes: [], notes: [] },
				{ use: 'carries', superseded: { gate: [], status: [] }, statusNotes: [], notes: [] },
				{
					use: 'unused',
					superseded: { gate: [], status: [] },
					statusNotes: [],
					notes: unusedNotes,
				},
			])
		})

		it('M-9c: the entry removed → green still refuses the from red, with the lot moved route', async () => {
			const stranded = await renamedOwnRedEntryRemovedLotOf()

			const green = await tddIn({ cwd: stranded.lot.worktree, argv: ['green'] })

			const details = refusalDetailsOf({ lines: linesOf(green.output), label: A4_LABEL })
			expect({
				exitCode: green.exitCode,
				refused: details.length,
				route: details.join('').includes(MOVED_ROUTE),
			}).toEqual({ exitCode: 1, refused: 1, route: true })
		})
	},
)
