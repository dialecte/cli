/**
 * `lot approve` and the walk's order (NXT-1 D4 and its implementation note, R9, R10, R19): a CI-first lot landed as a change request, `ready` in R9, whose first
 * station start carries the `ordered` mark and whose walk still asks a step station (the FC-2 final state), is not
 * approved: `lot approve` names the station, its step and the walk's why and records nothing, and `lot review`'s approve
 * line names the same. A test review skipped by a person before the implementer started, a lot with no station entry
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
}): unknown[] {
	const position = { step: 1, worktreeCli: STEP_EVENTS_CLI }
	return stationRun({
		run: `run-${params.station}`,
		station: params.station,
		start: params.start,
		end: params.end,
		startFields: { ...position, ...(params.ordered && { ordered: true }) },
		endFields: position,
	})
}

/** A passing `tdd red` of the lot's worktree at `clock`. */
function redLines(params: { lot: LandedLot; clock: string }): unknown[] {
	return stepRun({
		run: 'run-tdd-red',
		step: 'tdd-red',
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
function writeFc2(params: { lot: LandedLot; ordered: boolean; skipAt?: string }): void {
	const { lot, ordered } = params
	writeEvents({
		lot,
		lines: [
			...stationLines({ station: 'test-writer', start: '09:00:00', end: '09:00:01', ordered }),
			...redLines({ lot, clock: '09:00:02' }),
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
		lines: stationLines({ station: 'implementer', start: '09:00:04', end: '09:00:05', ordered }),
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
						`^lot approve: ${LOT_NAME} not approved: .*${FC2_REASON.source}.*; nothing recorded, nothing queued$`,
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

describe(
	'lot approve: what is approved as today (R10, R19)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'R10: the test review skipped by a person before the implementer started, on a ready lot',
				ready: true,
				records: function skipped(lot: LandedLot) {
					writeFc2({ lot, ordered: true, skipAt: '09:00:03' })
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
