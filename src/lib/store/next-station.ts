import { isOwnWord } from '../events/station-words.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { reviewCoverageOf } from '../review-rounds/review-coverage.ts'
import {
	AGAIN_VERDICTS,
	EDIT_STATIONS,
	ENDED_FRAGMENTS,
	NEXT_STATION_WHY,
	RECORD_GATE_CHECKS,
	REVIEW_ROUND_CAPS,
	ROUND_STATIONS,
	STATION_NAMES,
	STATIONLESS_STATES,
	STEP_STATIONS,
	TEST_REVIEW_BACK_LIMIT,
	TEST_REVIEW_BACK_MAX,
	UNKNOWN_EFFORT_CAP,
} from './next-station.constants.ts'
import { highestReviewedRound, isStaleSnapshotRound, lastCompletedOf } from './round-order.ts'

import type {
	LotStatusCheckName,
	LotStatusStation,
	LotStatusStationKind,
} from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { BriefEffort } from './brief.types.ts'
import type {
	CheckName,
	CheckPoint,
	ClaimRole,
	PassedRound,
	PlacedEnd,
	RoundOutcome,
	StationName,
	StationRecords,
	StationWalk,
	TimelineEntry,
	TimelineIndex,
	WhyValues,
} from './next-station.types.ts'
import type { RoundOrderEnd } from './round-order.types.ts'
import type { LotStateName } from './store.types.ts'

/**
 * The cap of review rounds for an effort (low 1, medium 2, high 3); an unknown effort has the cap of 1 (33L1 D2).
 * One table for the walk and `lot snapshot`.
 */
export function capOf(params: { effort: BriefEffort | undefined }): number {
	return params.effort === undefined ? UNKNOWN_EFFORT_CAP : REVIEW_ROUND_CAPS[params.effort]
}

/**
 * The next station of a lot: a pure walk through the loop over the lot's records, the first unmet row wins (33L1
 * section 4). One pass indexes the timeline by position; each phase then reads that index.
 */
export function nextStation(records: StationRecords): LotStatusStation {
	return walkNextOf({ records, index: indexTimeline(records.timeline) })
}

/** The first unmet row of the walk over an indexed timeline. */
function walkNextOf(walk: StationWalk): LotStatusStation {
	return (
		terminalStateNext(walk) ??
		questionNext(walk) ??
		runningNext(walk) ??
		unrecordedNext(walk) ??
		stepsNext(walk) ??
		reviewRoundsNext(walk) ??
		closingNext(walk)
	)
}

/**
 * The walk's next and, for each brief step, its `stepNext` (null: done), from one `indexTimeline` pass over the
 * timeline as the walk places it (`asWalkPlacesIt` already applied) (STP-1 D7).
 */
export function stationWalkOf(records: StationRecords): {
	next: LotStatusStation
	stepNexts: ReadonlyMap<number, LotStatusStation | null>
} {
	const walk: StationWalk = { records, index: indexTimeline(records.timeline) }
	const stepNexts = new Map<number, LotStatusStation | null>()
	for (let step = 1; step <= records.steps; step++) stepNexts.set(step, stepNext({ walk, step }))
	return { next: walkNextOf(walk), stepNexts }
}

// ---------------------------------------------------------------------------------------------------------------
// The index: one pass over the timeline
// ---------------------------------------------------------------------------------------------------------------

/** The timeline indexed by position: placed ends by step and round, checks, snapshots, edits, open starts. */
function indexTimeline(timeline: TimelineEntry[]): TimelineIndex {
	const endedRuns = new Set<string>()
	let latestStart = -1
	timeline.forEach(function noteEach(entry, position) {
		if (entry.kind === 'station.end') endedRuns.add(entry.run)
		if (entry.kind === 'station.start') latestStart = position
	})
	const index: TimelineIndex = {
		stepEnds: new Map(),
		roundEnds: new Map(),
		independentEnds: [],
		independentFixerEnds: [],
		checks: new Map(),
		snapshots: new Set(),
		editPositions: [],
		namedGreen: lastNamedGreenOf(timeline),
		spoiledAt: lastSpoilingOf(timeline),
		running: null,
		stationRecorded: false,
		unplaced: 0,
		noEnd: [],
	}
	const seenEnds = new Set<string>()
	const startPositions = new Map<string, number>()
	timeline.forEach(function indexEach(entry, position) {
		indexEntry({
			index,
			entry,
			position,
			endedRuns,
			seenEnds,
			startPositions,
			latest: position === latestStart,
		})
	})
	return index
}

/** One timeline entry into the index; a second end of a run is skipped (it counts once). */
function indexEntry(params: {
	index: TimelineIndex
	entry: TimelineEntry
	position: number
	endedRuns: Set<string>
	seenEnds: Set<string>
	/** The position of each run's start seen so far. */
	startPositions: Map<string, number>
	/** Whether no later start follows (only a later start supersedes an open one; an end of another run, a snapshot or a check never closes it). */
	latest: boolean
}): void {
	const { index, entry, position, endedRuns, seenEnds, startPositions, latest } = params
	if (entry.kind === 'snapshot') {
		index.snapshots.add(entry.round)
		return
	}
	if (entry.kind === 'check') {
		if (entry.throwaway) return
		if (isNarrowedGreen(entry)) return
		const points = index.checks.get(entry.check) ?? []
		points.push({
			position,
			passed: entry.passed,
			stateHash: entry.stateHash,
			tests: entry.tests,
			judgedKey: entry.judgedKey,
		})
		index.checks.set(entry.check, points)
		return
	}
	index.stationRecorded = true
	if (entry.kind === 'station.start') {
		if (!startPositions.has(entry.run)) startPositions.set(entry.run, position)
		if (isEditStation(entry.station)) index.editPositions.push(position)
		if (endedRuns.has(entry.run)) return
		if (latest) index.running = entry
		else if (!index.noEnd.includes(entry.run)) index.noEnd.push(entry.run)
		return
	}
	if (seenEnds.has(entry.run)) return
	seenEnds.add(entry.run)
	if (isEditStation(entry.station)) index.editPositions.push(position)
	placeEnd({ index, entry, position, start: startPositions.get(entry.run) ?? null })
}

/** A narrowed `tdd green` proves no whole claim (W-17): the walk never reads it. */
function isNarrowedGreen(entry: Extract<TimelineEntry, { kind: 'check' }>): boolean {
	return entry.check === 'tdd-green' && entry.narrowed === true
}

/** Whether a check withdraws an earlier green as a proof: a `tdd red`, or a `tdd green` that did not pass. */
function isSpoiling(entry: Extract<TimelineEntry, { kind: 'check' }>): boolean {
	return entry.check === 'tdd-red' || (entry.check === 'tdd-green' && !entry.passed)
}

/** The position of the last check, no throwaway, that withdraws an earlier green as a proof; -1 when none. */
function lastSpoilingOf(timeline: TimelineEntry[]): number {
	return timeline
		.map(function spoils(entry) {
			return entry.kind === 'check' && !entry.throwaway && isSpoiling(entry)
		})
		.lastIndexOf(true)
}

/** The position of the last named `tdd green` that is no throwaway: it proves nothing, but an open claim's `why` says it ran. */
function lastNamedGreenOf(timeline: TimelineEntry[]): number | null {
	const position = timeline
		.map(function isNamed(entry) {
			return entry.kind === 'check' && !entry.throwaway && isNarrowedGreen(entry)
		})
		.lastIndexOf(true)
	return position === -1 ? null : position
}

/** A station end into its step, its round, or the independent review; counted `unplaced` when it has no place. */
function placeEnd(params: {
	index: TimelineIndex
	entry: Extract<TimelineEntry, { kind: 'station.end' }>
	position: number
	/** The position of its run's start; null for an end recorded alone. */
	start: number | null
}): void {
	const { index, entry, position, start } = params
	const { station } = entry
	if (!isStationName(station)) {
		index.unplaced += 1
		return
	}
	const end: PlacedEnd = {
		position,
		station,
		step: entry.step ?? null,
		round: entry.round ?? null,
		verdict: entry.verdict,
		exit: entry.exit,
		start,
		stateHash: entry.stateHash,
		tests: entry.tests,
	}
	if (station === 'independent-reviewer') index.independentEnds.push(end)
	else if (station === 'fixer' && followsIndependentFix(index)) index.independentFixerEnds.push(end)
	else if (STEP_STATIONS.includes(station))
		addPlaced({ index, ends: index.stepEnds, key: end.step, end })
	else if (isRoundAsker(station)) addPlaced({ index, ends: index.roundEnds, key: end.round, end })
}

/** An end under its step or round; without one it is `unplaced`. */
function addPlaced(params: {
	index: TimelineIndex
	ends: Map<number, PlacedEnd[]>
	key: number | null
	end: PlacedEnd
}): void {
	const { index, ends, key, end } = params
	if (key === null) {
		index.unplaced += 1
		return
	}
	const list = ends.get(key) ?? []
	list.push(end)
	ends.set(key, list)
}

/** Whether the last independent review so far asked for a fix (a `fixer` end then belongs to it, D11). */
function followsIndependentFix(index: TimelineIndex): boolean {
	return asksIndependentFix(index.independentEnds.at(-1))
}

/**
 * Whether an independent review's end asks for a fix: ended by the walk's rule with `fix-then-repass`. One rule for
 * the walk and the round reader (`roundRefusal`: the independent review's fixer takes no round).
 */
export function asksIndependentFix(
	review: Pick<PlacedEnd, 'verdict' | 'exit'> | undefined,
): boolean {
	return review !== undefined && isEnded(review) && review.verdict === 'fix-then-repass'
}

function isStationName(name: string): name is StationName {
	return (STATION_NAMES as readonly string[]).includes(name)
}

/** Whether a station name is one whose end carries a `--round` (a local guard: `round-cap.ts` imports this file). */
function isRoundAsker(name: StationName): name is (typeof ROUND_STATIONS)[number] {
	return (ROUND_STATIONS as readonly string[]).includes(name)
}

/** Whether a lot state answers without a station walk. */
function isStationlessState(state: LotStateName): state is (typeof STATIONLESS_STATES)[number] {
	return (STATIONLESS_STATES as readonly string[]).includes(state)
}

function isEditStation(name: string): boolean {
	return isStationName(name) && EDIT_STATIONS.includes(name)
}

// ---------------------------------------------------------------------------------------------------------------
// Rows 1-3 and the unknown walk
// ---------------------------------------------------------------------------------------------------------------

/** Row 1: a state that answers without a station walk. */
function terminalStateNext(walk: StationWalk): LotStatusStation | null {
	const { state } = walk.records
	if (!isStationlessState(state)) return null
	return nextOf({ walk, kind: 'none', why: whyOf({ name: 'lotState', values: { state } }) })
}

/** Row 2: an open question. */
function questionNext(walk: StationWalk): LotStatusStation | null {
	const id = walk.records.openQuestion
	if (id === null) return null
	return nextOf({ walk, kind: 'answer', why: whyOf({ name: 'questionOpen', values: { id } }) })
}

/** Row 3: the running start (R1). */
function runningNext(walk: StationWalk): LotStatusStation | null {
	const start = walk.index.running
	if (start === null) return null
	return nextOf({
		walk,
		kind: 'running',
		station: start.station,
		step: start.step,
		round: start.round,
		why: whyOf({
			name: 'running',
			values: { station: start.station, at: start.at, run: start.run },
		}),
	})
}

/** No station event while the worktree holds records: the host records nothing (never row 4). */
function unrecordedNext(walk: StationWalk): LotStatusStation | null {
	if (walk.index.stationRecorded || !walk.records.worktreeRecords) return null
	return nextOf({ walk, kind: 'unknown', why: whyOf({ name: 'noStationRecorded' }) })
}

// ---------------------------------------------------------------------------------------------------------------
// Rows 4-8: the steps
// ---------------------------------------------------------------------------------------------------------------

/** Rows 4-8 for each step in order; `null` when every step is done. */
function stepsNext(walk: StationWalk): LotStatusStation | null {
	for (let step = 1; step <= walk.records.steps; step += 1) {
		const next = stepNext({ walk, step })
		if (next !== null) return next
	}
	return null
}

/** Rows 4-6 of one step: written, red proved, tests reviewed (not at low effort); then its implementation. */
function stepNext(params: { walk: StationWalk; step: number }): LotStatusStation | null {
	const { walk, step } = params
	const ends = walk.index.stepEnds.get(step) ?? []
	const written = lastEndOf({ ends, station: 'test-writer' })
	if (written === undefined)
		return stationNext({
			walk,
			station: 'test-writer',
			step,
			why: whyOf({ name: 'noTest', values: { step } }),
		})
	if (!isEnded(written)) return againNext({ walk, end: written, step })
	const red = claimChecked({ walk, check: 'tdd-red', claim: written })
	if (red === null && isWindowClosed({ walk, checks: ['tdd-red'], claim: written }))
		return redWindowClosedNext({ walk, written, step })
	if (red === null)
		return checkNext({
			walk,
			check: 'tdd-red',
			step,
			why: whyOf({ name: 'redNotProved', values: { step } }),
		})
	if (walk.records.effort === 'low')
		return implementationNext({
			walk,
			ends,
			step,
			after: red,
			why: whyOf({ name: 'notImplementedLow', values: { step } }),
		})
	const review = lastEndOf({ ends, station: 'test-reviewer', after: red })
	const tests = walk.index.checks.get('tdd-red')?.find((point) => point.position === red)?.tests
	// a person's skip is an end recorded alone: it read nothing and keeps the order rule
	const skipped =
		review?.start === null && review.verdict === 'approve' && review.tests === undefined
	const approval = tests === undefined || skipped ? undefined : approvalOfTests({ ends, tests })
	if (approval !== undefined)
		return implementationNext({
			walk,
			ends,
			step,
			after: Math.max(red, approval.position),
			why: whyOf({ name: 'notImplemented', values: { step } }),
		})
	// no earlier approve stands after the implementer says a test is wrong: a later `back` alone is read first
	if (review?.verdict !== 'back' && (lastImplementerBack(ends)?.position ?? -1) > red)
		return stationNext({ walk, station: 'test-writer', step, why: whyOf({ name: 'testWrong' }) })
	if (review === undefined)
		return stationNext({
			walk,
			station: 'test-reviewer',
			step,
			why: whyOf({ name: 'testsNotReviewed', values: { step } }),
		})
	if (!isEnded(review)) return againNext({ walk, end: review, step })
	if (!isOwnWord({ station: review.station, verdict: review.verdict }))
		return judgedAgainNext({ walk, end: review, subject: `${review.station} step ${step}`, step })
	if (review.verdict === 'back') return testReviewBackNext({ walk, ends, step, review })
	// the approve read other tests than the red: a new red carries them, so no second review is asked
	if (tests !== undefined && !skipped && review.tests !== undefined && review.tests !== tests)
		return newRedNext({ walk, written, step })
	// with a fingerprinted red, an approve that read no tests is no review of them
	if (tests !== undefined && !skipped)
		return stationNext({
			walk,
			station: 'test-reviewer',
			step,
			why: whyOf({ name: 'testsNotReviewed', values: { step } }),
		})
	return implementationNext({
		walk,
		ends,
		step,
		after: review.position,
		why: whyOf({ name: 'notImplemented', values: { step } }),
	})
}

/**
 * The step's test review that approves the red's tests: the last one that read exactly them decides, before or after the
 * red; `undefined` when it does not approve. The implementer's last `back` says a test is wrong: no earlier one stands.
 */
function approvalOfTests(params: { ends: PlacedEnd[]; tests: string }): PlacedEnd | undefined {
	const { ends, tests } = params
	const wrong = lastImplementerBack(ends)
	const reviews = ends.filter(
		(end) =>
			end.station === 'test-reviewer' &&
			end.position > (wrong?.position ?? -1) &&
			isOwnWord({ station: end.station, verdict: end.verdict }),
	)
	const coverage = reviewCoverageOf({
		readings: reviews.map((end) => ({
			content: end.tests,
			word: end.verdict === 'approve' ? 'approve' : 'asks-fixes',
			by: String(end.position),
		})),
		content: tests,
	})
	if (coverage.kind !== 'covered') return undefined
	return reviews.find((review) => String(review.position) === coverage.by)
}

function lastImplementerBack(ends: PlacedEnd[]): PlacedEnd | undefined {
	return [...ends].reverse().find((end) => end.station === 'implementer' && end.verdict === 'back')
}

/** A red of the tests as they are now; once an edit station closed the writer's window, the test-writer. */
function newRedNext(params: {
	walk: StationWalk
	written: PlacedEnd
	step: number
}): LotStatusStation {
	const { walk, written, step } = params
	if (isWindowClosed({ walk, checks: ['tdd-red'], claim: written }))
		return redWindowClosedNext(params)
	return checkNext({
		walk,
		check: 'tdd-red',
		step,
		why: whyOf({ name: 'otherTestsApproved', values: { step } }),
	})
}

function redWindowClosedNext(params: {
	walk: StationWalk
	written: PlacedEnd
	step: number
}): LotStatusStation {
	const { walk, written, step } = params
	return stationNext({
		walk,
		station: 'test-writer',
		step,
		why: whyOf({
			name: 'redWindowClosed',
			values: { step, edit: closingEditOf({ walk, claim: written }) },
		}),
	})
}

/** Row 6 after a `back`: the test-writer again, or the person at the limit; the count resets on an approval. */
function testReviewBackNext(params: {
	walk: StationWalk
	ends: PlacedEnd[]
	step: number
	review: PlacedEnd
}): LotStatusStation {
	const { walk, ends, step, review } = params
	let backs = 0
	for (const end of ends) {
		if (end.station !== 'test-reviewer' || end.position > review.position) continue
		if (end.verdict === 'approve') backs = 0
		else if (end.verdict === 'back') backs += 1
	}
	if (backs >= TEST_REVIEW_BACK_LIMIT)
		return nextOf({
			walk,
			kind: 'question',
			step,
			why: whyOf({ name: 'testReviewBackLimit', values: { limit: TEST_REVIEW_BACK_LIMIT } }),
		})
	return stationNext({
		walk,
		station: 'test-writer',
		step,
		why: whyOf({ name: 'testReviewBack', values: { n: backs, max: TEST_REVIEW_BACK_MAX } }),
	})
}

/** Rows 7, 7b, 8: the implementer after the approval (or the red), then its claim checked; `null` when done. */
function implementationNext(params: {
	walk: StationWalk
	ends: PlacedEnd[]
	step: number
	after: number
	why: string
}): LotStatusStation | null {
	const { walk, ends, step, after, why } = params
	const implemented = lastEndOf({ ends, station: 'implementer', after })
	if (implemented === undefined) {
		const revised = revisedNext({ walk, ends, step, after })
		return revised === undefined
			? stationNext({ walk, station: 'implementer', step, why })
			: revised
	}
	if (!isEnded(implemented)) return againNext({ walk, end: implemented, step })
	if (implemented.verdict === 'back')
		return stationNext({ walk, station: 'test-writer', step, why: whyOf({ name: 'testWrong' }) })
	const unmet = unmetClaimChecks({ walk, claim: implemented, role: 'implementer' })
	if (unmet.length === 0) return null
	if (isWindowClosed({ walk, checks: unmet, claim: implemented })) {
		const later = laterStepClaimNext({ walk, step, from: implemented.position })
		if (later !== undefined) return later
		return stationNext({
			walk,
			station: 'implementer',
			step,
			why: whyOf({
				name: 'claimWindowClosed',
				values: { step, edit: closingEditOf({ walk, claim: implemented }) },
			}),
		})
	}
	return checkNext({
		walk,
		check: claimCheckAsked({ walk, role: 'implementer' }),
		step,
		why: claimWhyOf({
			walk,
			claim: implemented,
			why: whyOf({ name: 'claimUnchecked', values: { step } }),
		}),
	})
}

/**
 * A step revised after its implementation (STP-1 D1): its last implementer end ended, not `back`, before the last
 * test-writer end, in events mode. One window from `max(after, written)` reads the whole `tdd green`: a passing point
 * closes the step (`null`), a failed one names the implementer, none asks the green while the window is open and names
 * the implementer once an edit station closed it. `undefined` when the step is not such a revision (the caller's row).
 */
function revisedNext(params: {
	walk: StationWalk
	ends: PlacedEnd[]
	step: number
	after: number
}): LotStatusStation | null | undefined {
	const { walk, ends, step, after } = params
	if (walk.records.checks !== 'events') return undefined
	const written = lastEndOf({ ends, station: 'test-writer' })
	const implemented = lastEndOf({ ends, station: 'implementer' })
	if (written === undefined || implemented === undefined) return undefined
	if (!isEnded(implemented) || implemented.verdict === 'back') return undefined
	if (implemented.position >= written.position) return undefined
	const start = Math.max(after, written.position)
	const point = lastCheckPoint({
		walk,
		check: 'tdd-green',
		from: start,
		before: boundOf({ walk, check: 'tdd-green', after: start }),
	})
	if (point?.passed === true) return null
	const later = laterStepClaimNext({ walk, step, from: start })
	if (later !== undefined) return later
	if (point !== undefined)
		return stationNext({
			walk,
			station: 'implementer',
			step,
			why: whyOf({ name: 'revisedGreenFailed', values: { step } }),
		})
	if (isWindowClosed({ walk, checks: ['tdd-green'], claim: { position: start } }))
		return stationNext({
			walk,
			station: 'implementer',
			step,
			why: whyOf({
				name: 'revisedWindowClosed',
				values: { step, edit: closingEditOf({ walk, claim: { position: start } }) },
			}),
		})
	return checkNext({
		walk,
		check: 'tdd-green',
		step,
		why: whyOf({ name: 'revisedGreenAsked', values: { step } }),
	})
}

/**
 * A later brief step's implementer that ended after `from` carries the earlier step it bounded (STP-1 D5), events mode
 * only: `null` when a whole `tdd green` proves its claim (the earlier step is done), the later step's green check while
 * its claim is open, `undefined` when D5 is off or its window closed unproven (the caller's result stands).
 */
function laterStepClaimNext(params: {
	walk: StationWalk
	step: number
	from: number
}): LotStatusStation | null | undefined {
	const { walk, step, from } = params
	if (walk.records.checks !== 'events') return undefined
	let later: { claim: PlacedEnd; step: number } | undefined
	for (let at = step + 1; at <= walk.records.steps; at += 1) {
		const claim = lastEndOf({
			ends: walk.index.stepEnds.get(at) ?? [],
			station: 'implementer',
			after: from,
		})
		if (claim === undefined) continue
		if (later === undefined || claim.position > later.claim.position) later = { claim, step: at }
	}
	if (later === undefined) return undefined
	const { claim } = later
	if (!isEnded(claim) || claim.verdict === 'back') return undefined
	const proof = claimChecked({ walk, check: 'tdd-green', claim })
	if (proof !== null && proof > from) return null
	if (isWindowClosed({ walk, checks: ['tdd-green'], claim })) return undefined
	return checkNext({
		walk,
		check: 'tdd-green',
		step: later.step,
		why: claimWhyOf({
			walk,
			claim,
			why: whyOf({ name: 'claimUnchecked', values: { step: later.step } }),
		}),
	})
}

// ---------------------------------------------------------------------------------------------------------------
// Rows 9-13: the review rounds
// ---------------------------------------------------------------------------------------------------------------

/**
 * Rows 9-13 from the highest reviewed round (WRD-1 D2): a round below it is superseded, and an unreviewed round below
 * the highest snapshot round is stale, so neither is asked; `null` when a round is approved.
 */
function reviewRoundsNext(walk: StationWalk): LotStatusStation | null {
	const cap = walk.records.raisedCap ?? capOf({ effort: walk.records.effort })
	const highest = highestReviewedRound({ ends: roundOrderEndsOf(walk) })
	const highestSnapshot = Math.max(0, ...walk.index.snapshots)
	let passed: PlacedEnd | undefined
	for (let round = Math.max(1, highest); ; round += 1) {
		if (isStaleUnreviewedRound({ walk, round, highestSnapshot })) {
			// a later snapshot took the tree: the reviewer's start check accepts only the highest snapshot round
			passed = undefined
			continue
		}
		const outcome = roundNext({ walk, round, cap, passed })
		passed = undefined
		if (isPassedRound(outcome)) {
			// a passed round reviewed nothing: the loop takes round k+1 by its normal rules
			passed = outcome.passed
			continue
		}
		if (outcome === 'approved') {
			// a reopen round after this one takes the walk on at it (RW-1 3.4); none: the loop is done
			const reopened = (walk.records.reopenRounds ?? [])
				.filter((reopen) => reopen > round)
				.sort((first, second) => first - second)[0]
			if (reopened === undefined) return null
			round = reopened - 1
			continue
		}
		if (outcome !== 'fixed') return outcome
	}
}

/** The walk's placed round ends as the round readers take them: station, round and whether each completed. */
function roundOrderEndsOf(walk: StationWalk): RoundOrderEnd[] {
	return [...walk.index.roundEnds].flatMap(([round, ends]) =>
		ends.map((end) => ({ station: end.station, round, completed: isEnded(end) })),
	)
}

/**
 * The standing end of a round station after a position (RRV-1 D2): within `lastEndOf`'s window, its last completed
 * end, else its last end, so an end that failed after a completed one does not run the station again; the start check
 * reads the same end (`lastCompletedOf`).
 */
function standingEndOf(params: {
	ends: PlacedEnd[]
	station: StationName
	after?: number
}): PlacedEnd | undefined {
	const { ends, station, after = -1 } = params
	const window = ends.filter((end) => end.position > after && end.station === station)
	return lastCompletedOf({ ends: window, completed: isEnded }) ?? window.at(-1)
}

/** Whether a round has a snapshot, no completed reviewer end and sits below the highest snapshot round (B2). */
function isStaleUnreviewedRound(params: {
	walk: StationWalk
	round: number
	highestSnapshot: number
}): boolean {
	const { walk, round, highestSnapshot } = params
	if (!walk.index.snapshots.has(round)) return false
	const review = standingEndOf({ ends: walk.index.roundEnds.get(round) ?? [], station: 'reviewer' })
	if (review !== undefined && isEnded(review)) return false
	return isStaleSnapshotRound({ round, highestSnapshot })
}

/** Rows 9, 10, 13 of one round: its snapshot (or the cap question), its reviewer, then its fix. */
function roundNext(params: {
	walk: StationWalk
	round: number
	cap: number
	/** The previous round's reviewer end when it was passed: it names why this round is the next one. */
	passed?: PlacedEnd
}): RoundOutcome {
	const { walk, round, cap, passed } = params
	if (!walk.index.snapshots.has(round)) {
		if (round > cap && !walk.records.beyondCap.includes(round))
			return nextOf({
				walk,
				kind: 'question',
				round,
				why: whyOf({ name: 'roundCap', values: { cap } }),
			})
		return nextOf({
			walk,
			kind: 'snapshot',
			round,
			why:
				passed === undefined
					? whyOf({ name: 'notSnapshot', values: { round } })
					: whyOf({
							name: 'roundPassed',
							values: {
								round: round - 1,
								ended: endedLineOf({ verdict: passed.verdict }),
								next: round,
							},
						}),
		})
	}
	const ends = walk.index.roundEnds.get(round) ?? []
	const review = standingEndOf({ ends, station: 'reviewer' })
	if (review === undefined)
		return stationNext({
			walk,
			station: 'reviewer',
			round,
			why: whyOf({ name: 'notReviewed', values: { round } }),
		})
	if (!isEnded(review)) return againNext({ walk, end: review, round })
	if (review.verdict === 'approve') return 'approved'
	if (!isOwnWord({ station: review.station, verdict: review.verdict })) return { passed: review }
	return roundFixNext({ walk, ends, round, review })
}

/** Rows 11-12: the fixer after the round's last reviewer end, the adjudicator on `disagreed`, then the claim (a whole `tdd green` in events mode, the fast gate in records mode). */
function roundFixNext(params: {
	walk: StationWalk
	ends: PlacedEnd[]
	round: number
	review: PlacedEnd
}): RoundOutcome {
	const { walk, ends, round, review } = params
	const fixed = standingEndOf({ ends, station: 'fixer', after: review.position })
	if (fixed === undefined)
		return stationNext({
			walk,
			station: 'fixer',
			round,
			why: whyOf({ name: 'reviewerFix', values: { round } }),
		})
	if (!isEnded(fixed)) return againNext({ walk, end: fixed, round })
	let work = fixed
	if (fixed.verdict === 'disagreed') {
		const adjudicated = standingEndOf({ ends, station: 'adjudicator', after: fixed.position })
		if (adjudicated === undefined)
			return stationNext({
				walk,
				station: 'adjudicator',
				round,
				why: whyOf({ name: 'fixerDisagreed', values: { round } }),
			})
		if (!isEnded(adjudicated)) return againNext({ walk, end: adjudicated, round })
		work = adjudicated
	}
	const unmet = unmetClaimChecks({ walk, claim: work, role: 'fixer' })
	if (unmet.length === 0) return 'fixed'
	// a later edit superseded the claim: the next round's review and the closing check prove the later tree
	if (isWindowClosed({ walk, checks: unmet, claim: work })) return 'fixed'
	if (isProvenByEarlierGreen({ walk, claim: work })) return 'fixed'
	return checkNext({
		walk,
		check: claimCheckAsked({ walk, role: 'fixer' }),
		round,
		why: claimWhyOf({
			walk,
			claim: work,
			why: whyOf({ name: 'fixerClaimUnchecked', values: { round } }),
		}),
	})
}

// ---------------------------------------------------------------------------------------------------------------
// Rows 14-17: the closing rows
// ---------------------------------------------------------------------------------------------------------------

/**
 * The closing rows (CG-SK design, section 3): row 16b, the independent review's fix, first; then the rows of the lot's
 * landing flow, from the last edit.
 */
function closingNext(walk: StationWalk): LotStatusStation {
	const fix = independentFixNext(walk)
	if (fix !== null) return fix
	const lastEdit = walk.index.editPositions.at(-1) ?? -1
	return walk.records.flow === 'ci-first'
		? ciFirstClosingNext({ walk, lastEdit })
		: handoverClosingNext({ walk, lastEdit })
}

/** Rows 14, 15, 16, 17: the full gate after the last edit, contrib, the independent review, the hand-over. */
function handoverClosingNext(params: { walk: StationWalk; lastEdit: number }): LotStatusStation {
	const { walk, lastEdit } = params
	const fullGate = checkedAfter({ walk, check: 'gate-full', after: lastEdit })
	if (fullGate === null)
		return checkNext({ walk, check: 'gate-full', why: whyOf({ name: 'noFullGate' }) })
	if (walk.records.producer && checkedAfter({ walk, check: 'contrib', after: fullGate }) === null)
		return checkNext({ walk, check: 'contrib', why: whyOf({ name: 'noContrib' }) })
	return (
		independentReviewNext({ walk, after: fullGate, why: whyOf({ name: 'noIndependent' }) }) ??
		handoverNext(walk)
	)
}

/**
 * The CI-first closing rows: an independent review after the last edit, then `lot land`; in records mode a passing
 * fast gate after the last edit is asked first (the claims write no step events there). Never the full gate nor contrib.
 */
function ciFirstClosingNext(params: { walk: StationWalk; lastEdit: number }): LotStatusStation {
	const { walk, lastEdit } = params
	if (
		walk.records.checks !== 'events' &&
		checkedAfter({ walk, check: 'gate-fast', after: lastEdit }) === null
	)
		return checkNext({ walk, check: 'gate-fast', why: whyOf({ name: 'noFastGate' }) })
	if (reopenReviewStands({ walk, lastEdit }))
		return nextOf({ walk, kind: 'land', why: whyOf({ name: 'notLanded' }) })
	return (
		independentReviewNext({
			walk,
			after: lastEdit,
			why: whyOf({ name: 'noIndependentSinceEdit' }),
		}) ?? nextOf({ walk, kind: 'land', why: whyOf({ name: 'notLanded' }) })
	)
}

/** Whether an approving reviewer end of the last reopen round, after the last edit, stands for the independent review (RW-1 3.4). */
function reopenReviewStands(params: { walk: StationWalk; lastEdit: number }): boolean {
	const { walk, lastEdit } = params
	const last = (walk.records.reopenRounds ?? []).at(-1)
	if (last === undefined) return false
	const review = standingEndOf({
		ends: walk.index.roundEnds.get(last) ?? [],
		station: 'reviewer',
		after: lastEdit,
	})
	return review !== undefined && isEnded(review) && review.verdict === 'approve'
}

/** Row 16b: the last independent review asked for a fix: its fixer (no round), then the claim (a whole `tdd green` in events mode, the fast gate in records mode). */
function independentFixNext(walk: StationWalk): LotStatusStation | null {
	if (!followsIndependentFix(walk.index)) return null
	const review = walk.index.independentEnds.at(-1)
	const after = review === undefined ? -1 : review.position
	const fixed = lastEndOf({ ends: walk.index.independentFixerEnds, station: 'fixer', after })
	if (fixed === undefined)
		return stationNext({ walk, station: 'fixer', why: whyOf({ name: 'independentFix' }) })
	if (!isEnded(fixed)) return againNext({ walk, end: fixed })
	const unmet = unmetClaimChecks({ walk, claim: fixed, role: 'fixer' })
	if (unmet.length === 0) return null
	if (isWindowClosed({ walk, checks: unmet, claim: fixed }))
		return stationNext({
			walk,
			station: 'fixer',
			why: whyOf({
				name: 'independentClaimWindowClosed',
				values: { edit: closingEditOf({ walk, claim: fixed }) },
			}),
		})
	return checkNext({
		walk,
		check: claimCheckAsked({ walk, role: 'fixer' }),
		why: claimWhyOf({
			walk,
			claim: fixed,
			why: whyOf({ name: 'independentFixerClaimUnchecked' }),
		}),
	})
}

/** Row 16: an independent review ended after `after` (the full gate, or the last edit of a CI-first lot). */
function independentReviewNext(params: {
	walk: StationWalk
	after: number
	/** The `why` when none ended after it. */
	why: string
}): LotStatusStation | null {
	const { walk, after, why } = params
	const review = lastEndOf({
		ends: walk.index.independentEnds,
		station: 'independent-reviewer',
		after,
	})
	if (review === undefined)
		return stationNext({
			walk,
			station: 'independent-reviewer',
			why,
		})
	if (!isEnded(review)) return againNext({ walk, end: review })
	// no verdict, or a word the row does not read, never reads as done: the review runs again
	if (!isOwnWord({ station: review.station, verdict: review.verdict }))
		return judgedAgainNext({ walk, end: review, subject: review.station })
	return null
}

/** Row 17: the hand-over, written once a registry entry holds the lot folder. */
function handoverNext(walk: StationWalk): LotStatusStation {
	if (walk.records.registered)
		return nextOf({ walk, kind: 'none', why: whyOf({ name: 'handoverWritten' }) })
	return nextOf({ walk, kind: 'handover-write', why: whyOf({ name: 'noHandover' }) })
}

// ---------------------------------------------------------------------------------------------------------------
// Evidence and results
// ---------------------------------------------------------------------------------------------------------------

/** Ended: exit 0 or absent, and a verdict that does not run the station again (the walk's rule, the card's too). */
export function isEnded(end: Pick<PlacedEnd, 'verdict' | 'exit'>): boolean {
	if (end.exit !== undefined && end.exit !== 0) return false
	return end.verdict === undefined || !AGAIN_VERDICTS.includes(end.verdict)
}

/** The last end of a station after a position. */
function lastEndOf(params: {
	ends: PlacedEnd[]
	station: StationName
	after?: number
}): PlacedEnd | undefined {
	const { ends, station, after = -1 } = params
	for (let at = ends.length - 1; at >= 0; at -= 1) {
		const end = ends[at]
		if (end.position <= after) return undefined
		if (end.station === station) return end
	}
	return undefined
}

/**
 * The checks of a claim still unproven: a whole `tdd green` in events mode. In records mode an implementer's claim
 * needs the pair `tdd green` and the fast gate, a fixer's the fast gate (each worktree record covers earlier claims).
 */
function unmetClaimChecks(params: {
	walk: StationWalk
	claim: PlacedEnd
	role: ClaimRole
}): CheckName[] {
	const { walk, claim, role } = params
	return claimChecksOf({ walk, role }).filter(function isUnmet(check) {
		return claimChecked({ walk, check, claim }) === null
	})
}

/** The checks a claim of `role` needs: `tdd green` alone in events mode; records mode adds the fast gate (W-18). */
function claimChecksOf(params: { walk: StationWalk; role: ClaimRole }): CheckName[] {
	if (params.walk.records.checks !== 'records') return ['tdd-green']
	return params.role === 'implementer' ? ['tdd-green', 'gate-fast'] : ['gate-fast']
}

/** The check a claim asks for: records mode's pair or fast gate, `tdd green` alone otherwise. */
function claimCheckAsked(params: { walk: StationWalk; role: ClaimRole }): LotStatusCheckName {
	if (params.walk.records.checks !== 'records') return 'tdd-green'
	return params.role === 'implementer' ? 'tdd-green-and-gate-fast' : 'gate-fast'
}

/**
 * The position of the check that proves what stands at `after`: the last non-throwaway entry of that check after
 * it and before the next edit station, when it passed (a later failed entry cancels an earlier pass, D12).
 */
function checkedAfter(params: {
	walk: StationWalk
	check: CheckName
	after: number
}): number | null {
	const { walk, check, after } = params
	const point = lastCheckPoint({
		walk,
		check,
		from: after,
		before: boundOf({ walk, check, after }),
	})
	return point?.passed ? point.position : null
}

/**
 * The position of the check that proves a station's claim (D5, D29): the last non-throwaway entry of that check
 * before the next edit station, after the end, or inside the station's run when it ran on the tree the end handed
 * over (its `stateHash` the end's); a later failed entry cancels an earlier pass (D12).
 */
function claimChecked(params: {
	walk: StationWalk
	check: CheckName
	claim: PlacedEnd
}): number | null {
	const { walk, check, claim } = params
	const point = lastCheckPoint({
		walk,
		check,
		from: claimFrom(claim),
		before: boundOf({ walk, check, after: claim.position }),
	})
	if (point === undefined || !point.passed) return null
	if (point.position > claim.position || point.stateHash === claim.stateHash) return point.position
	return null
}

/**
 * Whether an earlier green still proves a round's claim, events mode only: with no `tdd green` in the claim's window,
 * the last whole one before it passed, on the claim's state and judged key, and nothing spoils it. Asked of a round
 * claim alone: one closed and unmet is `fixed` already, so a proof withdrawn later asks no station again.
 */
function isProvenByEarlierGreen(params: { walk: StationWalk; claim: PlacedEnd }): boolean {
	const { walk, claim } = params
	if (walk.records.checks !== 'events') return false
	const from = claimFrom(claim)
	const before = boundOf({ walk, check: 'tdd-green', after: claim.position })
	if (lastCheckPoint({ walk, check: 'tdd-green', from, before }) !== undefined) return false
	const green = lastCheckPoint({ walk, check: 'tdd-green', from: -1, before: from + 1 })
	if (green === undefined || !green.passed || green.position < walk.index.spoiledAt) return false
	const end = walk.records.timeline[claim.position]
	const key = end?.kind === 'station.end' ? end.judgedKey : undefined
	return isSameKnown(green.stateHash, claim.stateHash) && isSameKnown(green.judgedKey, key)
}

/** Whether both values are known and equal. */
function isSameKnown(first: string | undefined, second: string | undefined): boolean {
	return first !== undefined && first === second
}

/** Where a claim's window opens: its run's start when the end says what tree it handed over, else its end. */
function claimFrom(claim: PlacedEnd): number {
	return claim.start !== null && claim.stateHash !== undefined ? claim.start : claim.position
}

/**
 * Whether a check run now can no longer prove a claim: in a worktree, an edit station after the claim bounds the
 * window of one of the unmet `checks`.
 */
function isWindowClosed(params: {
	walk: StationWalk
	checks: readonly CheckName[]
	claim: Pick<PlacedEnd, 'position'>
}): boolean {
	const { walk, checks, claim } = params
	if (walk.records.checks === 'none') return false
	return checks.some(function isBounded(check) {
		return boundOf({ walk, check, after: claim.position }) !== undefined
	})
}

/** The edit station that closed a claim's window, as `<station> start` or `<station> end`. */
function closingEditOf(params: { walk: StationWalk; claim: Pick<PlacedEnd, 'position'> }): string {
	const { walk, claim } = params
	const position = walk.index.editPositions.find(function isLaterEdit(at) {
		return at > claim.position
	})
	const entry = position === undefined ? undefined : walk.records.timeline[position]
	if (entry === undefined || entry.kind === 'check' || entry.kind === 'snapshot') return 'edit'
	return `${entry.station} ${entry.kind === 'station.start' ? 'start' : 'end'}`
}

/** The last non-throwaway entry of a check after `from` and before `before` (no bound when undefined). */
function lastCheckPoint(params: {
	walk: StationWalk
	check: CheckName
	from: number
	before: number | undefined
}): CheckPoint | undefined {
	const { from, before } = params
	const points = params.walk.index.checks.get(params.check) ?? []
	for (let at = points.length - 1; at >= 0; at -= 1) {
		const point = points[at]
		if (point.position <= from) return undefined
		if (before === undefined || point.position < before) return point
	}
	return undefined
}

/**
 * The bound of a check proving what stands at `after`: the next edit station after it. None for a gate record in
 * `records` mode (R1-1): a worktree keeps one record per gate mode, so a later green record of that mode stands for
 * every earlier claim (a later failed one still cancels them, D12).
 */
function boundOf(params: {
	walk: StationWalk
	check: CheckName
	after: number
}): number | undefined {
	const { walk, check, after } = params
	if (walk.records.checks === 'records' && RECORD_GATE_CHECKS.includes(check)) return undefined
	return walk.index.editPositions.find(function isLaterEdit(position) {
		return position > after
	})
}

/** A station end with `failed`, `limit` or a non-zero exit: the same station again. */
function againNext(params: {
	walk: StationWalk
	end: PlacedEnd
	step?: number
	round?: number
}): LotStatusStation {
	const { walk, end, step, round } = params
	const why =
		end.verdict !== undefined && AGAIN_VERDICTS.includes(end.verdict)
			? whyOf({ name: 'stationAgain', values: { station: end.station, verdict: end.verdict } })
			: whyOf({ name: 'stationAgainExit', values: { station: end.station, exit: end.exit ?? 0 } })
	return stationNext({ walk, station: end.station, step, round, why })
}

/** The fragment of a `why` that says how an end ended: without a verdict, or with the word it carries. */
export function endedLineOf(params: { verdict: string | undefined }): string {
	const { verdict } = params
	return verdict === undefined
		? ENDED_FRAGMENTS.withoutVerdict
		: fillMessage({ template: ENDED_FRAGMENTS.withVerdict, values: { verdict } })
}

/** Whether a round's outcome is a passed round (its reviewer ended without a word of its row). */
function isPassedRound(outcome: RoundOutcome): outcome is PassedRound {
	return typeof outcome === 'object' && 'passed' in outcome
}

/** A judging end without a word of its row: the same station again, on the live tree (D3b). */
function judgedAgainNext(params: {
	walk: StationWalk
	end: PlacedEnd
	subject: string
	step?: number
}): LotStatusStation {
	const { walk, end, subject, step } = params
	return stationNext({
		walk,
		station: end.station,
		step,
		why: whyOf({
			name: 'judgedAgain',
			values: { subject, ended: endedLineOf({ verdict: end.verdict }) },
		}),
	})
}

function stationNext(params: {
	walk: StationWalk
	station: StationName
	step?: number
	round?: number
	why: string
}): LotStatusStation {
	return nextOf({ ...params, kind: 'station' })
}

/** A check to run, or `unknown` when the worktree's cli records no steps (D12). */
function checkNext(params: {
	walk: StationWalk
	check: LotStatusCheckName
	step?: number
	round?: number
	why: string
}): LotStatusStation {
	if (params.walk.records.checks === 'none')
		return nextOf({ walk: params.walk, kind: 'unknown', why: whyOf({ name: 'noStepRecords' }) })
	return nextOf({ ...params, kind: 'check' })
}

function nextOf(params: {
	walk: StationWalk
	kind: LotStatusStationKind
	why: string
	station?: string
	check?: LotStatusCheckName
	step?: number
	round?: number
}): LotStatusStation {
	const { walk, kind, why, station, check, step, round } = params
	return {
		kind,
		station: station ?? null,
		check: check ?? null,
		step: step ?? null,
		round: round ?? null,
		why,
		unplaced: walk.index.unplaced,
		noEnd: [...walk.index.noEnd],
	}
}

/**
 * A claim's `why`, with the named `tdd green` when one came after the claim's run start (its end when it has no
 * start) and after the last whole green: the green was run, and it proved nothing.
 */
function claimWhyOf(params: { walk: StationWalk; claim: PlacedEnd; why: string }): string {
	const { walk, claim, why } = params
	const { namedGreen, checks } = walk.index
	const lastWholeGreen = checks.get('tdd-green')?.at(-1)?.position ?? -1
	if (namedGreen === null || namedGreen <= Math.max(claim.start ?? claim.position, lastWholeGreen))
		return why
	return whyOf({ name: 'claimAfterNamedGreen', values: { why } })
}

/** A `why` line from its `NEXT_STATION_WHY` template. */
function whyOf(params: { name: keyof typeof NEXT_STATION_WHY; values?: WhyValues }): string {
	const values: Record<string, string> = {}
	for (const [placeholder, value] of Object.entries(params.values ?? {}))
		values[placeholder] = String(value)
	return fillMessage({ template: NEXT_STATION_WHY[params.name], values })
}

/** The running start (R1): the latest start of the timeline when its run has no end (one rule for the walk, `readStationNext` and the open-edit checks). */
export function runningStart(timeline: TimelineEntry[]): TimelineIndex['running'] {
	return indexTimeline(timeline).running
}

/** The edit station's start the walk reads as running. */
export function runningEditStart(timeline: TimelineEntry[]): TimelineIndex['running'] {
	const running = runningStart(timeline)
	return running !== null && isEditStation(running.station) ? running : null
}
