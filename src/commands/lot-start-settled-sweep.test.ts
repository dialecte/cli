/**
 * `lot start` sweeps the store's settled lots before the new lot starts, then refuses a disk under the floor; a dry
 * run only reads the disk, a simulated start does neither. Real repositories; the disk is the `diskFree` seam.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { failGitReadsOf } from '../../test/failing-git.ts'
import { AGED } from '../../test/landing-lot.constants.ts'
import { cardsLogOf } from '../../test/landing-lot.ts'
import { landingLotOf } from '../../test/landing-lot.ts'
import { landingHostOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import { snapshotOf } from '../../test/lot-start-workspace.ts'
import { otherLivePid } from '../../test/other-live-pid.ts'
import {
	heldSweepLockOf,
	jsonStartOf,
	landedLotOf,
	lotsOf,
	startBeside,
	startSeamsOf,
	sweepLinesOf,
	targetOf,
	unreadableSweepLockOf,
	workspaceOf,
} from '../../test/settled-lots.ts'
import { landedRoundLotOf, runOf, sweep } from '../../test/sweep-settled.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	SWEEP_FAILED,
	SWEEP_LINE,
	SWEEP_LINE_NONE_KEPT,
	SWEEP_REASON_COUNT,
} from '../lib/cleanup/sweep-settled.constants.ts'
import { sweepFailureOf } from '../lib/cleanup/sweep-settled.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import {
	START_DISK_REFUSAL,
	START_DISK_REFUSAL_DRY_RUN,
	START_DISK_UNKNOWN,
} from './lot-start.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const GIGABYTE = 1024 ** 3
const ENOUGH = 100 * GIGABYTE
const SHORT = 14 * GIGABYTE
const CLOSED_ONE = fillMessage({
	template: SWEEP_LINE_NONE_KEPT,
	values: { n: '1', c: '1', o: '0' },
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('lot start sweeps first', { timeout: STORE_CASE_TIMEOUT }, () => {
	it("`finishStartChecked` → a merged lot's clean worktree closed before the new lot starts, one line", () => {
		const lot = landedLotOf()
		const stoodAtStart: boolean[] = []
		const { seams } = startSeamsOf({ free: ENOUGH, processes: [] })

		const result = startBeside({
			lot,
			name: 'lot-b',
			extra: [],
			seams: {
				...seams,
				addWorktree: function refuseAfterLooking() {
					stoodAtStart.push(existsSync(lot.worktree))
					return 'no worktree in this case'
				},
			},
		})

		expect({ stoodAtStart, lines: sweepLinesOf(result) }).toEqual({
			stoodAtStart: [false],
			lines: [CLOSED_ONE],
		})
	})

	it('`finishStartChecked` under --json → key swept holding the run, none with nothing to say', () => {
		const lot = landedLotOf()
		const { seams } = startSeamsOf({ free: ENOUGH, processes: [] })

		const answers = ['lot-b', 'lot-c'].map(function started(name) {
			const result = startBeside({ lot, seams, name, extra: ['--json'] })
			const json = JSON.parse(result.output) as Record<string, unknown>
			return { exitCode: result.exitCode, keyed: 'swept' in json, swept: json.swept }
		})

		expect(answers).toStrictEqual([
			{
				exitCode: 0,
				keyed: true,
				swept: {
					candidates: [lot.name],
					closed: [{ lot: lot.name, item: 'worktree', path: lot.worktree }],
					kept: [],
					hostUnread: [],
					leftLots: [],
					reclaimed: [],
					counts: { kinds: {}, texts: {} },
				},
			},
			{ exitCode: 0, keyed: false, swept: undefined },
		])
	})

	it.each([
		{ failure: 'the sweep lock held by another process', arrange: heldSweepLockOf },
		{ failure: 'a sweep lock that cannot be read', arrange: unreadableSweepLockOf },
	])('`finishStartChecked`, $failure → one sweep: line and the start goes on', ({ arrange }) => {
		const lot = landedLotOf()
		const line = arrange(lot)
		const { seams } = startSeamsOf({ free: ENOUGH, processes: [] })

		const result = startBeside({ lot, seams, name: 'lot-b', extra: [] })

		expect({
			exitCode: result.exitCode,
			lines: sweepLinesOf(result),
			lots: lotsOf(lot).length,
		}).toEqual({ exitCode: 0, lines: [line], lots: 2 })
	})

	it.each([
		{ failure: 'the sweep lock held by another process', arrange: heldSweepLockOf },
		{ failure: 'a sweep lock that cannot be read', arrange: unreadableSweepLockOf },
	])(
		'`finishStartChecked` under --json, $failure → one more key, sweepSkipped, holding the line',
		({ arrange }) => {
			const nothing = jsonStartOf(landingLotOf())
			const lot = landedLotOf()
			const line = arrange(lot)

			expect(jsonStartOf(lot)).toEqual({
				exitCode: 0,
				keys: [...nothing.keys, 'sweepSkipped'].sort(),
				sweepSkipped: line,
				lots: 2,
			})
		},
	)
})

describe('lot start on a short disk', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot start, free disk under the floor after the sweep → refused exit 2 naming it; no lot made', () => {
		const lot = landedLotOf()
		const stoodAtReading: boolean[] = []
		const { seams } = startSeamsOf({ free: SHORT, processes: [] })

		const result = startBeside({
			lot,
			name: 'lot-b',
			extra: [],
			seams: {
				...seams,
				diskFree: function readAfterLooking() {
					stoodAtReading.push(existsSync(lot.worktree))
					return SHORT
				},
			},
		})

		const refusal = fillMessage({
			template: START_DISK_REFUSAL,
			values: { free: '14.0', path: workspaceOf(lot), floor: '15', n: '1' },
		})
		expect({
			exitCode: result.exitCode,
			refused: result.output.split('\n').includes(refusal),
			stoodAtReading,
			lots: lotsOf(lot),
		}).toEqual({ exitCode: 2, refused: true, stoodAtReading: [false], lots: [lot.name] })
	})

	it('lot start, free disk unknown after the sweep → one line naming the folder, the start goes on', () => {
		const lot = landedLotOf()
		const { seams } = startSeamsOf({ free: undefined, processes: [] })

		const result = startBeside({ lot, seams, name: 'lot-b', extra: [] })

		const unknown = fillMessage({
			template: START_DISK_UNKNOWN,
			values: { path: workspaceOf(lot) },
		})
		expect({
			exitCode: result.exitCode,
			named: result.output.split('\n').filter((line) => line === unknown).length,
		}).toEqual({ exitCode: 0, named: 1 })
	})

	it('lot start --dry-run, free disk under the floor → the floor refusal, worded before the sweep, exit 2', () => {
		const lot = landedLotOf()
		const { seams, calls } = startSeamsOf({ free: SHORT, processes: [] })

		const result = startBeside({ lot, seams, name: 'lot-b', extra: ['--dry-run'] })

		const refusal = fillMessage({
			template: START_DISK_REFUSAL_DRY_RUN,
			values: { free: '14.0', path: workspaceOf(lot), floor: '15' },
		})
		expect({
			exitCode: result.exitCode,
			refused: result.output.split('\n').includes(refusal),
			removals: calls,
			stands: existsSync(lot.worktree),
			lots: lotsOf(lot),
		}).toEqual({ exitCode: 2, refused: true, removals: [], stands: true, lots: [lot.name] })
	})
})

describe('the seams of a start', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`StartSeams` spawner, process lister and free disk → the sweep and the floor read them', () => {
		const lot = landedLotOf()
		const { seams, calls, asked, listed } = startSeamsOf({ free: ENOUGH, processes: [] })

		startBeside({ lot, seams, name: 'lot-b', extra: [] })

		// one closed worktree: one removal; the processes read three times, for the sweep's facts, for the plan's
		// keep decision and again at the move
		expect({ removals: calls.length, listed: listed.length, asked }).toEqual({
			removals: 1,
			listed: 3,
			asked: [workspaceOf(lot)],
		})
	})

	it('`StartSeams` process lister naming a process in a settled worktree → kept, counted, start goes on', () => {
		const lot = landedLotOf()
		const processes = [{ pid: otherLivePid(), folder: lot.worktree }]
		const { seams } = startSeamsOf({ free: ENOUGH, processes })

		const result = startBeside({ lot, seams, name: 'lot-b', extra: [] })

		expect({
			exitCode: result.exitCode,
			stands: existsSync(lot.worktree),
			lines: sweepLinesOf(result),
		}).toEqual({
			exitCode: 0,
			stands: true,
			lines: [
				fillMessage({
					template: SWEEP_LINE,
					values: {
						n: '1',
						c: '0',
						m: '1',
						reasons: fillMessage({
							template: SWEEP_REASON_COUNT,
							values: {
								count: '1',
								reason: `a process works in ${lot.worktree}: pid ${processes[0].pid}`,
							},
						}),
						o: '0',
					},
				}),
			],
		})
	})
})

describe('a start that only looks', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{ start: '--dry-run', extra: ['--dry-run'], reads: 1 },
		{ start: 'a simulated start', extra: ['--simulate', 'ready'], reads: 0 },
	])(
		'lot start --dry-run and a simulated start, $start → nothing swept, written or removed',
		({ extra, reads }) => {
			const lot = landedLotOf()
			const unread = targetOf({ lot, later: [] })
			mergeOnOrigin({ repository: unread.repository, how: 'squash' })
			const { seams, calls, asked, listed } = startSeamsOf({ free: ENOUGH, processes: [] })
			const before = [lot, unread].map((one) => snapshotOf(one.lotFolder))

			const result = startBeside({ lot, seams, name: 'lot-b', extra })

			expect({
				exitCode: result.exitCode,
				lines: sweepLinesOf(result),
				removals: calls,
				listed,
				asked,
				stands: [existsSync(lot.worktree), existsSync(unread.worktree)],
				factWritten: existsSync(join(unread.lotFolder, 'landed.json')),
				lots: [lot, unread].map((one) => snapshotOf(one.lotFolder)),
				cards: existsSync(cardsLogOf(lot)) ? readFileSync(cardsLogOf(lot), 'utf8') : '',
			}).toEqual({
				exitCode: 0,
				lines: [],
				removals: [],
				listed: [],
				asked: Array.from({ length: reads }, () => workspaceOf(lot)),
				stands: [true, true],
				factWritten: false,
				lots: before,
				cards: '',
			})
		},
	)
})

describe('a sweep that cannot read what a lot holds', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('`sweepOf`, the HEAD reflog read refused → each item kept, its route the verb that reads again', () => {
		const { lot, throwaway } = landedRoundLotOf()
		failGitReadsOf({ pattern: 'rev-parse --git-path logs/HEAD' })
		function lineOf(params: { root: string; again: string }): string {
			const { root, again } = params
			return `could not read the reflog of HEAD: git rev-parse --git-path logs/HEAD in ${root}; once git reads it again: ${again}`
		}

		const run = runOf(
			sweep({
				lot,
				now: AGED,
				host: landingHostOf({}).host,
				processes: [],
				deadline: Number.MAX_SAFE_INTEGER,
			}),
		)

		expect({
			closed: run.closed,
			kept: run.kept.map((one) => [one.item, one.reason]).sort(),
			stands: [existsSync(lot.worktree), existsSync(throwaway)],
		}).toEqual({
			closed: [],
			kept: [
				['throwaway', lineOf({ root: throwaway, again: `dialecte lot prune ${lot.name}` })],
				['worktree', lineOf({ root: lot.worktree, again: `dialecte lot close ${lot.name}` })],
			],
			stands: [true, true],
		})
	})

	it('`sweepFailureOf` a parser error → its kind and place, never the text it read', () => {
		let error: unknown
		try {
			JSON.parse('{"token":"s3cret" oops')
		} catch (thrown) {
			error = thrown
		}

		expect(sweepFailureOf({ template: SWEEP_FAILED, error })).toBe(
			'sweep: JSON syntax error at position 18 (line 1 column 19)',
		)
	})
})
