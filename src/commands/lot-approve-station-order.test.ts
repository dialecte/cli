/**
 * `lot approve` and the walk's order (NXT-1 D4 and its implementation note, R9, R10, R19, STP-1 A-18): a CI-first lot
 * landed as a change request, `ready` in R9, whose first station start carries the `ordered` mark and whose walk still
 * asks a step station (the FC-2 final state) or a step-level check (its red, its claim's green, the green of a revised
 * step), is not approved: `lot approve` names the station or the check, its step and the walk's why and records nothing,
 * and `lot review`'s approve line names the same. A test review skipped by a person before the implementer started, a lot with no station entry
 * and a lot whose first start has no mark are approved as today. Every record is written whole, raw.
 */
import { appendFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { CI_FIRST_WORKFLOW, LANDED_CHANGE_REQUEST } from '../../test/landed-status-lot.constants.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { reopenHost } from '../../test/reopen-lot.ts'
import { stationRun, stepRun, timeOf } from '../../test/report-events.ts'
import { git } from '../../test/scratch-repository.ts'
import { STEP_EVENTS_CLI } from '../../test/station-records-workspace.constants.ts'
import { transitionOf } from '../../test/store-records.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { LANDING_FILE } from '../lib/handover/land-lot.constants.ts'
import { CLI_PACKAGE } from '../lib/skills/cli-invocations.constants.ts'
import { runLotApprove } from './lot-approve.ts'
import { runLotReview } from './lot-review.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ChangeRequestLot } from '../../test/lot-describe.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const APPROVE_NOW = new Date('2026-11-27T10:00:00Z')

type LandedLot = ChangeRequestLot & { head: string }

/** A lot of a CI-first repository, landed as change request #7 at its worktree's HEAD; moved to `ready` when asked. */
function landedCiFirstLot(params: { ready: boolean } = { ready: false }): LandedLot {
	const lot = changeRequestLot({
		...(params.ready && { later: [transitionOf({ seq: 2, state: 'ready', kind: 'ready' })] }),
		mainFiles: {
			'package.json': `${JSON.stringify({ name: CLI_PACKAGE })}\n`,
			'.github/workflows/ci.yml': CI_FIRST_WORKFLOW,
		},
	})
	const head = git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	writeFileSync(
		join(lot.lotFolder, LANDING_FILE),
		JSON.stringify({
			schema: 1,
			...LANDED_CHANGE_REQUEST,
			branch: 'feat/x',
			head,
			replaced: [],
			at: '2026-11-27T09:00:00Z',
		}),
	)
	return { ...lot, head }
}

/** A station run of step 1, its start marked `ordered` when asked. */
function stationLines(params: {
	station: string
	start: string
	end: string
	ordered: boolean
	verdict?: string
}): unknown[] {
	const position = { step: 1, worktreeCli: STEP_EVENTS_CLI }
	return stationRun({
		run: `run-${params.station}-${params.start}`,
		station: params.station,
		start: params.start,
		end: params.end,
		startFields: { ...position, ...(params.ordered && { ordered: true }) },
		endFields: { ...position, ...(params.verdict !== undefined && { verdict: params.verdict }) },
	})
}

/** A passing `tdd red` or `tdd green` of the lot's worktree at `clock`. */
function checkLines(params: {
	lot: LandedLot
	check: 'tdd-red' | 'tdd-green'
	clock: string
}): unknown[] {
	return stepRun({
		run: `run-${params.check}-${params.clock}`,
		step: params.check,
		start: params.clock,
		end: params.clock,
		worktree: params.lot.worktree,
	})
}

/** The lot's `events.jsonl` appended with `lines`, under the lot's name. */
function writeEvents(params: { lot: LandedLot; lines: unknown[] }): void {
	appendFileSync(
		join(params.lot.lotFolder, 'events.jsonl'),
		params.lines
			.map((line) => `${JSON.stringify({ ...(line as object), lot: LOT_NAME })}\n`)
			.join(''),
	)
}

/** The test-writer ended and its red proved; a person's skip of the test review at `skipAt` when given; then the implementer. */
function writeFc2(params: {
	lot: LandedLot
	ordered: boolean
	skipAt?: string
	greenAt?: string
}): void {
	const { lot, ordered } = params
	writeEvents({
		lot,
		lines: [
			...stationLines({ station: 'test-writer', start: '09:00:00', end: '09:00:01', ordered }),
			...checkLines({ lot, check: 'tdd-red', clock: '09:00:02' }),
		],
	})
	if (params.skipAt !== undefined) {
		const skip = {
			schema: 1,
			at: timeOf(params.skipAt),
			station: 'test-reviewer',
			step: 1,
			by: 'person-a',
			reason: 'reviewed by hand',
		}
		writeFileSync(join(lot.lotFolder, 'station-skips.jsonl'), `${JSON.stringify(skip)}\n`)
	}
	writeEvents({
		lot,
		lines: [
			...stationLines({ station: 'implementer', start: '09:00:04', end: '09:00:05', ordered }),
			...(params.greenAt === undefined
				? []
				: checkLines({ lot, check: 'tdd-green', clock: params.greenAt })),
		],
	})
}

/** The test-writer ended and its red proved, ordered: nothing after it. */
function writeWritten(lot: LandedLot): void {
	writeEvents({
		lot,
		lines: [
			...stationLines({
				station: 'test-writer',
				start: '09:00:00',
				end: '09:00:01',
				ordered: true,
			}),
			...checkLines({ lot, check: 'tdd-red', clock: '09:00:02' }),
		],
	})
}

/** A step reviewed, implemented and proven by a green, then revised: its test-writer again, a red, an approving review; no green after it. */
function writeRevised(lot: LandedLot): void {
	const ordered = true
	writeWritten(lot)
	writeEvents({
		lot,
		lines: [
			...stationLines({
				station: 'test-reviewer',
				start: '09:00:03',
				end: '09:00:04',
				ordered,
				verdict: 'approve',
			}),
			...stationLines({ station: 'implementer', start: '09:00:05', end: '09:00:06', ordered }),
			...checkLines({ lot, check: 'tdd-green', clock: '09:00:07' }),
			...stationLines({ station: 'test-writer', start: '09:00:08', end: '09:00:09', ordered }),
			...checkLines({ lot, check: 'tdd-red', clock: '09:00:10' }),
			...stationLines({
				station: 'test-reviewer',
				start: '09:00:11',
				end: '09:00:12',
				ordered,
				verdict: 'approve',
			}),
		],
	})
}

/** `lot approve --by reviewer` on an approvable host: exit, output and whether an approval was written. */
function approveOf(lot: LandedLot) {
	const result = runLotApprove({
		cwd: lot.workspace.repository,
		argv: [LOT_NAME, '--by', 'reviewer'],
		host: reopenHost({ head: lot.head, draft: false, approvable: true }).host,
		now: APPROVE_NOW,
	})
	return {
		exitCode: result.exitCode,
		output: result.output,
		recorded: existsSync(join(lot.lotFolder, 'approvals.jsonl')),
	}
}

/** The `approve:` line of `lot review` on an approvable host. */
function reviewApproveLineOf(lot: LandedLot): string | undefined {
	const result = runLotReview({
		cwd: lot.workspace.repository,
		argv: [LOT_NAME, '--no-open'],
		host: reopenHost({ head: lot.head, draft: false, approvable: true }).host,
	})
	return result.output.split('\n').find((line) => line.startsWith('approve: '))
}

/** `text` as a regular expression's literal. */
function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const FC2_REASON = /test-reviewer.*step 1.*step 1: tests not reviewed/

describe(
	'lot approve: a walk that still asks a step station is not approved (R9)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it("the FC-2 final state (ordered) on a ready lot -> lot approve refused naming the test review of the first step and the walk's why, nothing recorded", () => {
			const lot = landedCiFirstLot({ ready: true })
			writeFc2({ lot, ordered: true })

			expect(approveOf(lot)).toEqual({
				exitCode: 1,
				output: expect.stringMatching(
					new RegExp(
						`^lot approve: ${escapeRegExp(LOT_NAME)} not approved: .*${FC2_REASON.source}.*; nothing recorded, nothing queued$`,
					),
				),
				recorded: false,
			})
		})

		it('the FC-2 final state (ordered) on a ready lot -> the approve line of lot review names the same', () => {
			const lot = landedCiFirstLot({ ready: true })
			writeFc2({ lot, ordered: true })

			expect(reviewApproveLineOf(lot)).toMatch(
				new RegExp(`^approve: would refuse: .*${FC2_REASON.source}`),
			)
		})
	},
)

const CHECK_ROWS = [
	{
		name: "A-18: the test-writer ended, its red not proved on a ready lot -> lot approve refused naming the check tdd-red, step 1 and the walk's why, nothing recorded",
		records: function redAsked(lot: LandedLot) {
			writeEvents({
				lot,
				lines: stationLines({
					station: 'test-writer',
					start: '09:00:00',
					end: '09:00:01',
					ordered: true,
				}),
			})
		},
		reason: /tdd-red.*step 1.*test-writer step 1 ended, red not proved/,
	},
	{
		name: "A-18: the implementer ended after a skipped review, no green after it on a ready lot -> lot approve refused naming the check tdd-green, step 1 and the walk's why, nothing recorded",
		records: function claimAsked(lot: LandedLot) {
			writeFc2({ lot, ordered: true, skipAt: '09:00:03' })
		},
		reason: /tdd-green.*step 1.*implementer step 1 ended, claim unchecked/,
	},
	{
		name: "A-18: a step revised after its implementation, no green after the review on a ready lot -> lot approve refused naming the check tdd-green, step 1 and the walk's why, nothing recorded",
		records: writeRevised,
		reason:
			/tdd-green.*step 1.*step 1: revised after implementation, a passing whole tdd green closes it/,
	},
]

describe(
	'lot approve: a walk that still asks a step-level check is not approved (A-18)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(CHECK_ROWS.map((row): [string, (typeof CHECK_ROWS)[number]] => [row.name, row]))(
			'%s',
			(_title, { records, reason }) => {
				const lot = landedCiFirstLot({ ready: true })
				records(lot)

				expect(approveOf(lot)).toEqual({
					exitCode: 1,
					output: expect.stringMatching(
						new RegExp(
							`^lot approve: ${escapeRegExp(LOT_NAME)} not approved: .*${reason.source}.*; nothing recorded, nothing queued$`,
						),
					),
					recorded: false,
				})
			},
		)

		it('A-18: a step revised after its implementation, no green after the review on a ready lot -> the approve line of lot review names the same', () => {
			const lot = landedCiFirstLot({ ready: true })
			writeRevised(lot)

			expect(reviewApproveLineOf(lot)).toMatch(
				/^approve: would refuse: .*tdd-green.*step 1.*step 1: revised after implementation, a passing whole tdd green closes it/,
			)
		})

		it('A-18: a step revised after its implementation, a passing green after the review on a ready lot -> approved, recorded', () => {
			const lot = landedCiFirstLot({ ready: true })
			writeRevised(lot)
			writeEvents({ lot, lines: checkLines({ lot, check: 'tdd-green', clock: '09:00:13' }) })

			expect(approveOf(lot)).toMatchObject({ exitCode: 0, recorded: true })
		})
	},
)

describe(
	'lot approve: what is approved as today (R10, R19)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'R10: the test review skipped by a person before the implementer started, its claim proven by a green, on a ready lot',
				ready: true,
				records: function skipped(lot: LandedLot) {
					writeFc2({ lot, ordered: true, skipAt: '09:00:03', greenAt: '09:00:06' })
				},
			},
			{
				name: 'R19: no station entry in the timeline',
				ready: false,
				records: function nothing() {},
			},
			{
				name: 'R19: the FC-2 final state, its first start with no ordered mark',
				ready: false,
				records: function unmarked(lot: LandedLot) {
					writeFc2({ lot, ordered: false })
				},
			},
		])('$name -> approved, recorded', ({ ready, records }) => {
			const lot = landedCiFirstLot({ ready })
			records(lot)

			expect(approveOf(lot)).toMatchObject({ exitCode: 0, recorded: true })
		})
	},
)
