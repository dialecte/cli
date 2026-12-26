/**
 * `lot station start|end` under the lot's station lock (SSL-1): a call reads, decides and appends inside one hold, so
 * two racing calls never decide from the same records. No row times a collision: either the racing call runs in a
 * second process from inside the verb's own append, or a second process holds `station.lock` (taken straight through
 * the pid lock), writes what a racing call would have written, then frees it.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { CLI_SOURCE } from '../../test/handover-store-scenario.constants.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	station,
	workplaceOf,
} from '../../test/lot-station-workspace.ts'
import { LANDED_NUMBER, REOPEN_REASON, VERB_NOW } from '../../test/reopen-lot.constants.ts'
import { reopenableLot, startIn } from '../../test/reopen-lot.ts'
import {
	approvedQueuedHost,
	holdsLine,
	recordsOf,
	reopenWords,
	stateNameOf,
} from '../../test/reopen-station.ts'
import { eventOf } from '../../test/report-events.ts'
import { judgingStation } from '../../test/runner-attestation.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { stampLastEndTree } from '../../test/station-end-tree.ts'
import { setIdentityEffort, writeLotBrief } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { HOLD_SCRIPT, PID_LOCK_MODULE, RELEASED_AT_FILE } from '../../test/two-writers.constants.ts'
import { startHeldChild } from '../../test/two-writers.ts'
import { ownProcessStartTime } from '../lib/process-start-time.ts'
import { REOPEN_LINES } from '../lib/store/reopen-lot.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { LotEvent } from '../lib/events/event.types.ts'

/** The station lock's file in the lot folder, written out: never read from the code under test. */
const STATION_LOCK_FILE_NAME = 'station.lock'

/** How long the holding child keeps the lock: only a verb that does not wait reads before the child has written. */
const STATION_HOLD_MS = 3000

/** The hold of a child that is killed while it holds: never reached. */
const KILLED_HOLD_MS = 45_000

/** The bound of the racing second process: a guard against a hang, above the 10 s a station call waits. */
const RACING_CALL_BOUND_MS = 60_000

const TRANSITIONS_MODULE = pathToFileURL(
	join(import.meta.dirname, '../lib/store/transitions.ts'),
).href

/**
 * After the hold (`args[0]` the pid-lock module, `args[1]` the lock): appends `args[3]` to the file `args[2]`, notes
 * the time, then frees the lock. The write comes before the release.
 */
const APPEND_AND_RELEASE_SCRIPT = `
	const { releasePidLock } = await import(args[0])
	const { appendFileSync } = await import('node:fs')
	appendFileSync(args[2], args[3])
	writeFileSync(join(folder, '${RELEASED_AT_FILE}'), String(Date.now()))
	releasePidLock({ lockPath: args[1] })
`

/** Imports `appendTransition` from `args[2]` before it takes the lock, so no import runs while the lock is held. */
const TRANSITION_HOLD_SCRIPT = `
	const { appendTransition } = await import(args[2])
	${HOLD_SCRIPT}
`

/** After the hold: appends the transition draft `args[4]` to the lot `args[3]`, then frees the lock. */
const TRANSITION_AND_RELEASE_SCRIPT = `
	const { releasePidLock } = await import(args[0])
	appendTransition({ lotFolder: args[3], next: () => JSON.parse(args[4]) })
	releasePidLock({ lockPath: args[1] })
`

/**
 * What a row runs once, inside the verb: before its first station append, after the release of `station.lock`, or
 * before its first review-record refresh.
 */
const { race } = vi.hoisted(() => ({
	race: {} as {
		beforeAppend?: () => void
		afterRelease?: () => void
		beforeRefresh?: () => void
	},
}))

vi.mock('../lib/events/write-event.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/events/write-event.ts')>()
	return {
		...actual,
		writeEvent: (params: Parameters<typeof actual.writeEvent>[0]) => {
			const run = params.event.kind.startsWith('station.') ? race.beforeAppend : undefined
			if (run !== undefined) {
				race.beforeAppend = undefined
				run()
			}
			return actual.writeEvent(params)
		},
	}
})

vi.mock('../lib/pid-lock.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/pid-lock.ts')>()
	return {
		...actual,
		releasePidLock: (params: Parameters<typeof actual.releasePidLock>[0]) => {
			actual.releasePidLock(params)
			// the file name written out: this factory runs before the module's constants
			if (!params.lockPath.endsWith('station.lock')) return
			const run = race.afterRelease
			race.afterRelease = undefined
			run?.()
		},
	}
})

vi.mock('../lib/review-rounds/review-record.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/review-rounds/review-record.ts')>()
	return {
		...actual,
		refreshReviewRecord: (params: Parameters<typeof actual.refreshReviewRecord>[0]) => {
			const run = race.beforeRefresh
			race.beforeRefresh = undefined
			run?.()
			return actual.refreshReviewRecord(params)
		},
	}
})

afterEach(function restore() {
	race.beforeAppend = undefined
	race.afterRelease = undefined
	race.beforeRefresh = undefined
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: () => Case | Promise<Case> }

const START_WORDS = ['start', 'test-writer', '--step', '1']

/** A tree id that no repository holds. */
const UNHELD_TREE = '0123456789abcdef0123456789abcdef01234567'

function lockOf(lot: { lotFolder: string }): string {
	return join(lot.lotFolder, STATION_LOCK_FILE_NAME)
}

/** The station events of the lot of `kind`. */
function stationEventsOf(params: {
	lot: StationLot
	kind: 'station.start' | 'station.end'
}): LotEvent[] {
	return eventsOf(params.lot).filter((event) => event.kind === params.kind)
}

/** The same station call made by a second, real node process. */
function racingCall(params: { lot: StationLot; words: string[] }) {
	const { lot, words } = params
	const run = spawnSync(process.execPath, [CLI_SOURCE, 'lot', 'station', lot.name, ...words], {
		cwd: workplaceOf({ lot }),
		encoding: 'utf8',
		timeout: RACING_CALL_BOUND_MS,
	})
	return { exitCode: run.status, stdout: run.stdout, stderr: run.stderr }
}

/** A second process that takes the lot's `station.lock`, runs `release` after `holdMs`, and is ready once it holds. */
async function holdStationLock(params: {
	lot: { lotFolder: string }
	hold?: string
	release: string
	args: string[]
	holdMs?: number
}) {
	const folder = temporaryFolder('station-lock-held-')
	const lockPath = lockOf(params.lot)
	const held = startHeldChild({
		folder,
		hold: params.hold ?? HOLD_SCRIPT,
		release: params.release,
		holdMs: params.holdMs ?? STATION_HOLD_MS,
		args: [PID_LOCK_MODULE, lockPath, ...params.args],
	})
	await held.ready
	if (!existsSync(lockPath)) throw new Error('the Given: the child holds no station.lock')
	return { ...held, folder }
}

/** A holder that appends `lines` to the lot's events before it frees the lock. */
function holdAndAppend(params: { lot: StationLot; lines: string }) {
	return holdStationLock({
		lot: params.lot,
		release: APPEND_AND_RELEASE_SCRIPT,
		args: [params.lot.eventsFile, params.lines],
	})
}

/** A holder killed while it holds, its exit awaited: its `station.lock` stays behind. */
async function leaveKilledHoldersLock(lot: StationLot): Promise<void> {
	const held = await holdStationLock({
		lot,
		release: '',
		args: [],
		holdMs: KILLED_HOLD_MS,
	})
	held.kill()
	await held.exited
	if (!existsSync(lockOf(lot))) throw new Error('the Given: no leftover station.lock')
}

function lineOf(event: LotEvent): string {
	return `${JSON.stringify(event)}\n`
}

/** The raced open `test-writer` start of the holder. */
function racedStart(lot: StationLot): LotEvent {
	return eventOf({
		id: 'ev-raced-start',
		at: new Date().toISOString(),
		kind: 'station.start',
		lot: lot.name,
		run: 'ev-raced-start',
		station: 'test-writer',
		step: 1,
	})
}

/** An open test-writer run of the lot, ended by the holder (with `over`) while `end` of it waits. */
async function endAfterRacingEnd(over: Record<string, unknown>) {
	const lot = createStationLot()
	station(lot, START_WORDS)
	const started = stationEventsOf({ lot, kind: 'station.start' })[0] as unknown as Record<
		string,
		unknown
	>
	const run = String(started.run)
	// only what a real end carries: a start's own fields (executor, ordered) are on no end
	const racing = eventOf({
		id: 'ev-raced-end',
		at: new Date().toISOString(),
		kind: 'station.end',
		lot: lot.name,
		run,
		station: 'test-writer',
		step: 1,
		...(started.worktreeCli !== undefined && { worktreeCli: started.worktreeCli }),
		...over,
	})
	const held = await holdAndAppend({ lot, lines: lineOf(racing) })
	const ended = station(lot, ['end', 'test-writer', '--run', run])
	await held.exited
	const ends = stationEventsOf({ lot, kind: 'station.end' }).map((event) => event.id)
	return { lot, run, ended, ends }
}

/**
 * A reviewer run ended while another process starts a test-writer, at the first of: the release of `station.lock`,
 * the review record's refresh.
 */
function reviewerEndedBeforeAStart(flags: string[]): Case {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
	const start = judgingStation({ lot, words: ['start', 'reviewer', '--round', '1', '--json'] })
	const run = (JSON.parse(start.output) as { run: string }).run
	let inner: ReturnType<typeof racingCall> | undefined
	function startTestWriter() {
		race.afterRelease = undefined
		race.beforeRefresh = undefined
		inner = racingCall({ lot, words: START_WORDS })
	}
	race.afterRelease = startTestWriter
	race.beforeRefresh = startTestWriter

	const ended = judgingStation({
		lot,
		words: ['end', 'reviewer', '--run', run, '--verdict', 'approve', ...flags],
	})

	return {
		observed: {
			inner: inner === undefined ? 'not run' : [inner.exitCode, inner.stderr],
			outer: ended.exitCode,
			namesOpenEdit: ended.output.includes('end test-writer --run'),
			openKey: ended.output.includes('"open"'),
		},
		expected: { inner: [0, ''], outer: 0, namesOpenEdit: false, openKey: false },
	}
}

const ROWS: Row[] = [
	{
		name: 'R1: the same start by a second process between the decision and the append -> it waits, then exit 1 naming this holder; one station.start',
		run: function racingStart() {
			const lot = createStationLot()
			let inner: ReturnType<typeof racingCall> | undefined
			race.beforeAppend = function startAgain() {
				inner = racingCall({ lot, words: START_WORDS })
			}

			const outer = station(lot, START_WORDS)

			return {
				observed: {
					outer: outer.exitCode,
					inner,
					starts: stationEventsOf({ lot, kind: 'station.start' }).length,
				},
				expected: {
					outer: 0,
					inner: {
						exitCode: 1,
						stdout: '',
						stderr: `lot station: the stations of ${lot.name} are locked by process ${process.pid} (started ${ownProcessStartTime()}): wait for it or stop it, then run this again\n`,
					},
					starts: 1,
				},
			}
		},
	},
	{
		name: 'R2: a test-writer start written while the lock is held -> the waiting start is refused by the open station, nothing more written, the lock gone',
		run: async function startAfterRacingStart() {
			const lot = createStationLot()
			const racing = racedStart(lot)
			const held = await holdAndAppend({ lot, lines: lineOf(racing) })

			const refused = station(lot, START_WORDS)
			await held.exited

			return {
				observed: {
					refused,
					events: eventsOf(lot).map((event) => event.id),
					lock: existsSync(lockOf(lot)),
				},
				expected: {
					refused: {
						exitCode: 2,
						output: `lot station: the test-writer station of ${lot.name} is open (run ev-raced-start, started ${racing.at}): end it first: dialecte lot station ${lot.name} end test-writer --run ev-raced-start`,
					},
					events: ['ev-raced-start'],
					lock: false,
				},
			}
		},
	},
	{
		name: 'R3: the same end written while the lock is held -> the waiting end answers already, one end of the run',
		run: async function endAfterSameEnd() {
			const { lot, run, ended, ends } = await endAfterRacingEnd({})

			return {
				observed: {
					exitCode: ended.exitCode,
					already: ended.output.includes(
						`lot station: ${lot.name} test-writer end: already recorded, run ${run}`,
					),
					ends,
				},
				expected: { exitCode: 0, already: true, ends: ['ev-raced-end'] },
			}
		},
	},
	{
		name: 'R4: an end with --exit 1 written while the lock is held -> the waiting end of other fields is refused naming it, one end',
		run: async function endAfterOtherEnd() {
			const { run, ended, ends } = await endAfterRacingEnd({ exit: 1 })

			return {
				observed: { ended, ends },
				expected: {
					ended: {
						exitCode: 2,
						output: `lot station: the run ${run} has the end ev-raced-end already, with other fields`,
					},
					ends: ['ev-raced-end'],
				},
			}
		},
	},
	{
		name: 'R5: the reopen transition written while the lock is held -> the waiting --reopen start finds the lot reopened: one reopen transition, no host call',
		run: async function reopenAfterRacingReopen() {
			const lot = reopenableLot()
			const host = approvedQueuedHost({ lot })
			const last = recordsOf(lot).transitions.at(-1)!
			const draft = {
				at: VERB_NOW.toISOString(),
				lot: last.lot,
				state: 'working',
				position: { step: 1, of: last.position.of, station: 'test-writer', round: null },
				cause: { kind: 'reopen', by: 'host', reason: REOPEN_REASON },
				question: null,
				simulated: false,
				reopened: {
					number: LANDED_NUMBER,
					url: `https://example.test/pull/${LANDED_NUMBER}`,
					head: lot.head,
					landedAt: '2026-11-27T09:00:00Z',
					round: 1,
				},
			}
			const held = await holdStationLock({
				lot,
				hold: TRANSITION_HOLD_SCRIPT,
				release: TRANSITION_AND_RELEASE_SCRIPT,
				args: [TRANSITIONS_MODULE, lot.lotFolder, JSON.stringify(draft)],
			})

			const result = startIn({ lot, words: reopenWords(), now: VERB_NOW, host: host.host })
			const child = await held.exited

			return {
				observed: {
					child: child.exit,
					exitCode: result.exitCode,
					reopenedAlready: holdsLine({
						output: result.output,
						line: {
							template: REOPEN_LINES.already,
							values: { lot: LOT_NAME, number: String(LANDED_NUMBER) },
						},
					}),
					reopenTransitions: recordsOf(lot).transitions.filter(
						(transition) => transition.cause.kind === 'reopen',
					).length,
					state: stateNameOf(lot),
					calls: host.calls,
				},
				expected: {
					child: 0,
					exitCode: 0,
					reopenedAlready: true,
					reopenTransitions: 1,
					state: 'working',
					calls: [],
				},
			}
		},
	},
	{
		name: 'R6: a step.start appended while the lock is held -> every earlier byte kept, then the start stamped at or after the release',
		run: async function startAfterAnotherLine() {
			const lot = createStationLot()
			function stepLine(id: string): string {
				return lineOf(
					eventOf({
						id,
						at: new Date().toISOString(),
						kind: 'step.start',
						lot: lot.name,
						run: id,
						step: 'tdd-red',
						by: 'cli',
					}),
				)
			}
			const first = stepLine('ev-first-step')
			const during = stepLine('ev-step-during-hold')
			appendFileSync(lot.eventsFile, first)
			const held = await holdAndAppend({ lot, lines: during })

			const result = station(lot, START_WORDS)
			await held.exited

			const text = readFileSync(lot.eventsFile, 'utf8')
			// every line but the two given: those the waiting start added
			const added = text
				.split('\n')
				.filter((line) => line !== '' && !`${first}${during}`.includes(`${line}\n`))
				.map((line) => JSON.parse(line) as LotEvent)
			const releasedAt = Number(readFileSync(join(held.folder, RELEASED_AT_FILE), 'utf8'))
			return {
				observed: {
					exitCode: result.exitCode,
					kept: text.startsWith(`${first}${during}`),
					added: added.map((event) => event.kind),
					stampedAfterRelease: Date.parse(added[0]?.at ?? '') >= releasedAt,
				},
				expected: {
					exitCode: 0,
					kept: true,
					added: ['station.start'],
					stampedAfterRelease: true,
				},
			}
		},
	},
	{
		name: 'R7: the lock of a holder killed while it held -> the start is written and station.lock is gone',
		run: async function startAfterKilledHolder() {
			const lot = createStationLot()
			await leaveKilledHoldersLock(lot)

			const result = station(lot, START_WORDS)

			return {
				observed: {
					exitCode: result.exitCode,
					starts: stationEventsOf({ lot, kind: 'station.start' }).length,
					lock: existsSync(lockOf(lot)),
				},
				expected: { exitCode: 0, starts: 1, lock: false },
			}
		},
	},
	{
		name: 'R8: end reviewer, a test-writer started after its append (text) -> the second process is not held up, no open-edit line',
		run: function textAnswer() {
			return reviewerEndedBeforeAStart([])
		},
	},
	{
		name: 'R8: end reviewer, a test-writer started after its append (--json) -> the second process is not held up, no open key',
		run: function jsonAnswer() {
			return reviewerEndedBeforeAStart(['--json'])
		},
	},
	{
		name: "R9: a killed holder's lock and a worktree git cannot read, start implementer twice -> both refused naming the read and the route, none throws, nothing written, the lock gone",
		run: async function startCheckThrows() {
			const lot = createStationLot()
			workplaceOf({ lot })
			recordWalkUpTo({ lot, station: 'implementer', step: 1 })
			stampLastEndTree({ lot, tree: UNHELD_TREE })
			// a HEAD that is no ref: git refuses the folder
			writeFileSync(join(lot.worktree, '.git', 'HEAD'), 'no ref\n')
			await leaveKilledHoldersLock(lot)
			const before = eventsOf(lot).length
			function answered(): { exitCode: number; output: string } {
				try {
					const { exitCode, output } = station(lot, ['start', 'implementer', '--step', '1'])
					return { exitCode, output }
				} catch (error) {
					return { exitCode: -1, output: `thrown: ${(error as Error).message}` }
				}
			}

			const answers = [answered(), answered()]

			const refused = {
				exitCode: 2,
				output: expect.stringMatching(
					new RegExp(
						`^lot station: the implementer station of ${lot.name} cannot start: a read its checks need failed: git cat-file --batch-check in ${lot.worktree}[\\s\\S]*not a git repository[\\s\\S]*\\nroute: repair what that line names, then run this start again$`,
					),
				),
			}
			return {
				observed: {
					answers,
					written: eventsOf(lot).length - before,
					lock: existsSync(lockOf(lot)),
				},
				expected: { answers: [refused, refused], written: 0, lock: false },
			}
		},
	},
]

describe('lot station under the station lock', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', async (row) => {
		const { observed, expected } = await row.run()

		expect(observed).toEqual(expected)
	})
})
