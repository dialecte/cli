/**
 * `lot land` and the walk's order (NXT-1 D4, R8, R10, R19): a CI-first lot whose first station start carries the
 * `ordered` mark and whose walk still asks a step station (the FC-2 final state: the implementer ran past the test
 * review) or holds an open run is refused, exit 1, naming the station, its step and the walk's why: nothing pushed, no
 * change request opened. A lot whose test review a person skipped before the implementer started, a lot with no
 * station entry and a lot whose first start has no mark (started before the check) land as today. Every record is
 * written whole, raw, at the test day's clock.
 */
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { CI_FIRST_WORKFLOW } from '../../test/landed-status-lot.constants.ts'
import { stationRun, stepRun, timeOf } from '../../test/report-events.ts'
import { scopeGuardLotOf } from '../../test/scope-guard-lot.ts'
import { git } from '../../test/scratch-repository.ts'
import { STEP_EVENTS_CLI } from '../../test/station-records-workspace.constants.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { landLot } from '../lib/handover/land-lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RecordingHost } from '../../test/land-lot.types.ts'
import type { ScopeGuardLot } from '../../test/scope-guard-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-11-24T12:00:00.000Z')

/** A station run of step 1 from `start` to `end` (an open run when `end` is null), its start marked `ordered` when asked. */
function stationLines(params: {
	station: string
	start: string
	end: string | null
	ordered: boolean
}): unknown[] {
	const position = { step: 1, worktreeCli: STEP_EVENTS_CLI }
	const [start, ...end] = stationRun({
		run: `run-${params.station}`,
		station: params.station,
		start: params.start,
		end: params.end,
		startFields: { ...position, ...(params.ordered && { ordered: true }) },
		endFields: position,
	})
	return [start, ...end]
}

/** A passing `tdd red` of the lot's worktree at `clock`. */
function redLines(params: { lot: ScopeGuardLot; clock: string }): unknown[] {
	return stepRun({
		run: 'run-tdd-red',
		step: 'tdd-red',
		start: params.clock,
		end: params.clock,
		worktree: params.lot.worktree,
	})
}

/** The FC-2 final state: test-writer step 1 ended, its red proved, the implementer started and ended (no test review). */
function fc2Lines(params: { lot: ScopeGuardLot; ordered: boolean }): unknown[] {
	return [
		...stationLines({
			station: 'test-writer',
			start: '09:00:00',
			end: '09:00:01',
			ordered: params.ordered,
		}),
		...redLines({ lot: params.lot, clock: '09:00:02' }),
		...stationLines({
			station: 'implementer',
			start: '09:00:04',
			end: '09:00:05',
			ordered: params.ordered,
		}),
	]
}

/** The lot's `events.jsonl` appended with `lines`, under the lot's name. */
function writeEvents(params: { lot: ScopeGuardLot; lines: unknown[] }): void {
	appendFileSync(
		join(params.lot.lotFolder, 'events.jsonl'),
		params.lines
			.map((line) => `${JSON.stringify({ ...(line as object), lot: params.lot.name })}\n`)
			.join(''),
	)
}

/** A person's skip of test-reviewer step 1 at `clock`, as `lot station skip` writes it. */
function writeTestReviewSkip(params: { lot: ScopeGuardLot; clock: string }): void {
	const skip = {
		schema: 1,
		at: timeOf(params.clock),
		station: 'test-reviewer',
		step: 1,
		by: 'person-a',
		reason: 'reviewed by hand with the lead',
	}
	writeFileSync(join(params.lot.lotFolder, 'station-skips.jsonl'), `${JSON.stringify(skip)}\n`)
}

/** A CI-first lot ready to land, its records written by `records`. */
function lotWith(records: (lot: ScopeGuardLot) => void): ScopeGuardLot {
	const lot = scopeGuardLotOf({ baseFiles: { '.github/workflows/ci.yml': CI_FIRST_WORKFLOW } })
	records(lot)
	return lot
}

/** `lot land` of the lot through `host`. */
function land(params: { lot: ScopeGuardLot; host: RecordingHost }) {
	const { lot } = params
	return landLot({
		lot: lot.name,
		worktree: lot.worktree,
		branch: lot.branch,
		base: 'main',
		lotFolder: lot.lotFolder,
		host: params.host.host,
		now: NOW,
	})
}

/** Whether origin holds the lot's branch. */
function pushed(lot: ScopeGuardLot): boolean {
	return git({
		root: lot.repository.root,
		args: ['ls-remote', '--heads', lot.repository.origin],
	}).includes(`refs/heads/${lot.branch}`)
}

/** What a land did: its exit, its lines, whether the branch was pushed and the change requests opened. */
function landed(lot: ScopeGuardLot) {
	const host = recordingHost()
	const result = land({ lot, host })
	return {
		exitCode: result.exitCode,
		lines: result.lines,
		pushed: pushed(lot),
		opened: host.calls.filter((call) => call.startsWith('open ')),
	}
}

describe(
	'lot land: a walk that still asks a step station refuses the land (R8)',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: "the FC-2 final state (ordered) -> refused naming test-reviewer step 1 and the walk's why",
				records: function fc2(lot: ScopeGuardLot) {
					writeEvents({ lot, lines: fc2Lines({ lot, ordered: true }) })
				},
				pattern:
					/^lot land: .*test-reviewer.*step 1.*step 1: tests not reviewed.*: nothing pushed$/,
			},
			{
				name: 'an ordered test-writer step 1 run open -> refused naming the running test-writer',
				records: function openRun(lot: ScopeGuardLot) {
					writeEvents({
						lot,
						lines: stationLines({
							station: 'test-writer',
							start: '09:00:00',
							end: null,
							ordered: true,
						}),
					})
				},
				pattern: /^lot land: .*test-writer running since .*: nothing pushed$/,
			},
		])('$name: exit 1, nothing pushed, no change request', ({ records, pattern }) => {
			const lot = lotWith(records)

			expect(landed(lot)).toEqual({
				exitCode: 1,
				lines: [expect.stringMatching(pattern)],
				pushed: false,
				opened: [],
			})
		})
	},
)

describe('lot land: what lands as today (R10, R19)', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each([
		{
			name: 'R10: the test review skipped by a person before the implementer started',
			records: function skipped(lot: ScopeGuardLot) {
				writeEvents({
					lot,
					lines: [
						...stationLines({
							station: 'test-writer',
							start: '09:00:00',
							end: '09:00:01',
							ordered: true,
						}),
						...redLines({ lot, clock: '09:00:02' }),
					],
				})
				writeTestReviewSkip({ lot, clock: '09:00:03' })
				writeEvents({
					lot,
					lines: stationLines({
						station: 'implementer',
						start: '09:00:04',
						end: '09:00:05',
						ordered: true,
					}),
				})
			},
		},
		{
			name: 'R19: no station entry in the timeline',
			records: function nothing() {},
		},
		{
			name: 'R19: the FC-2 final state, its first start with no ordered mark (started before the check)',
			records: function unmarked(lot: ScopeGuardLot) {
				writeEvents({ lot, lines: fc2Lines({ lot, ordered: false }) })
			},
		},
	])('$name -> lands, pushed', ({ records }) => {
		const lot = lotWith(records)

		expect(landed(lot)).toMatchObject({ exitCode: 0, pushed: true })
	})
})
