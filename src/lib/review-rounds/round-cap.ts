/**
 * The one reader of the review rounds a lot may take (A4): the cap and its go-ahead rows, the current round, a round
 * used once by a completed run, the adjudicator after a disagreement, the independent review's rounds; and the rounds
 * that verified something, which a ledger fix may name (A5). Files only: no git, no process.
 */
import { join } from 'node:path'

import { pairRuns } from '../events/pair-runs.ts'
import { pairedKeyOf, startOf, startsByRun } from '../events/paired-key.ts'
import { readEvents } from '../events/read-events.ts'
import { STATION_VERDICTS } from '../events/station-event.constants.ts'
import { isOwnWord } from '../events/station-words.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { riskCapOf } from '../risk/risk-records.ts'
import { ROUND_STATIONS } from '../store/next-station.constants.ts'
import { asksIndependentFix, endedLineOf, isEnded } from '../store/next-station.ts'
import { reopenRoundsOf } from '../store/reopen-state.ts'
import { highestReviewedRound, isSupersededRound, lastCompletedOf } from '../store/round-order.ts'
import { readBeyondCapRows, snapshotTimeOf } from '../store/station-records.ts'
import { STATION_NEXT_COMMANDS, STORE_FILES } from '../store/store.constants.ts'
import { verbPrefix } from './review-round-verbs.ts'
import {
	CAP_BODIES,
	CAP_REFUSALS,
	CAP_SOURCE_EFFORT,
	CAP_SOURCE_EFFORT_CLASS,
	DECIDE_REFUSALS,
	NO_ROUND_YET,
	NO_SNAPSHOT_ROUNDS,
	ROUND_REFUSALS,
	ROUNDS_LIST_SEPARATOR,
	STATION_VERB,
} from './review-rounds.constants.ts'
import { snapshotRounds } from './round-names.ts'

import type { RiskCap } from '../risk/risk.types.ts'
import type {
	RoundAsker,
	OpenRoundStart,
	RoundEnd,
	RoundRefusal,
	RoundRefusalParams,
	RoundStory,
	VerifiedRounds,
} from './round-cap.types.ts'

/** The refusal of `station` taking `round` in `folder`; undefined when allowed. */
export function roundRefusal(params: RoundRefusalParams): RoundRefusal {
	const { folder, station, round } = params
	if (station === 'independent-reviewer') return undefined
	const story = readRoundStory({ folder })
	if (station === 'finding')
		return round === undefined ? undefined : findingRefusal({ folder, round, story })
	if (round === undefined) {
		if (station === 'fixer' && asksIndependentFix(lastIndependentEnd(story))) return undefined
		return fillMessage({ template: ROUND_REFUSALS.required, values: { station } })
	}
	const cap = beyondCapRefusal({
		verb: STATION_VERB,
		folder,
		round,
		riskCap: riskCapOf({ folder }),
	})
	if (cap !== undefined) return cap
	if (station === 'reviewer') return reviewerRefusal({ folder, round, story })
	if (station === 'fixer') return fixerRefusal({ folder, round, story })
	return adjudicatorRefusal({ folder, round, story })
}

/** Whether a station name is one whose start takes a review round (`reviewer`, `fixer`, `adjudicator`). */
export function isRoundStation(name: string): name is RoundAsker {
	return (ROUND_STATIONS as readonly string[]).includes(name)
}

/**
 * The beyond-cap line of `verb` for a round above the cap with no go-ahead row of it in `decisions.md`; undefined at
 * or below the cap, or with the row. `lot snapshot`, the station starts and the findings share it.
 */
export function beyondCapRefusal(params: {
	verb: string
	folder: string
	round: number
	riskCap: RiskCap
}): string | undefined {
	const { verb, riskCap } = params
	const values = beyondCapValuesOf(params)
	if (values === undefined) return undefined
	return fillMessage({
		template: riskCap.effort === undefined ? CAP_REFUSALS.noEffort : CAP_REFUSALS.beyondCap,
		values: { verb, ...values },
	})
}

/** The beyond-cap line without its verb, for a refusal that names the cap's go-ahead inside its own line. */
function beyondCapBodyOf(params: {
	folder: string
	round: number
	riskCap: RiskCap
}): string | undefined {
	const values = beyondCapValuesOf(params)
	if (values === undefined) return undefined
	return fillMessage({
		template: params.riskCap.effort === undefined ? CAP_BODIES.noEffort : CAP_BODIES.beyondCap,
		values,
	})
}

/** The values of the beyond-cap line; undefined at or below the cap, with the go-ahead row, or for a reopen round. */
function beyondCapValuesOf(params: {
	folder: string
	round: number
	riskCap: RiskCap
}): Record<string, string> | undefined {
	const { folder, round, riskCap } = params
	if (round <= riskCap.cap || hasGoAheadRow({ folder, round })) return undefined
	// a reopen round sits outside the cap (RW-1 4.3)
	if (reopenRoundsOf({ folder }).includes(round)) return undefined
	return {
		round: String(round),
		cap: String(riskCap.cap),
		capSource: capSourceOf({ riskCap }),
		folder,
	}
}

/** Whether a go-ahead row of `round` stands in the folder's `decisions.md`. */
export function hasGoAheadRow(params: { folder: string; round: number }): boolean {
	return readBeyondCapRows({ lotFolder: params.folder }).some((row) => row.round === params.round)
}

/**
 * The refusal of `lot decide <id> fixed <round>` naming a round that verified nothing (A5): neither a snapshot round
 * nor one of the independent rounds after the last snapshot (completed independent runs only, N3); undefined when it
 * names one.
 */
export function fixedRoundRefusal(params: { folder: string; round: number }): string | undefined {
	const { folder, round } = params
	const verified = readVerifiedRounds({ folder })
	if (isVerifiedRound({ verified, round })) return undefined
	return fillMessage({
		template: DECIDE_REFUSALS.fixedNoSuchRound,
		values: {
			round: String(round),
			folder,
			count: String(verified.independent),
			last: String(verified.last),
			rounds: verified.snapshots.length
				? verified.snapshots.join(ROUNDS_LIST_SEPARATOR)
				: NO_SNAPSHOT_ROUNDS,
		},
	})
}

/** The rounds that verified something in the folder: its snapshots, and the completed independent runs after the last. */
export function readVerifiedRounds(params: { folder: string }): VerifiedRounds {
	const story = readRoundStory(params)
	const last = story.snapshots.at(-1) ?? 0
	return {
		snapshots: story.snapshots,
		last,
		independent: completedIndependentAfter({ folder: params.folder, story, last }).length,
	}
}

/** Whether `round` is a snapshot round or one of the independent rounds above the last snapshot round. */
export function isVerifiedRound(params: { verified: VerifiedRounds; round: number }): boolean {
	const { verified, round } = params
	if (verified.snapshots.includes(round)) return true
	return round > verified.last && round <= verified.last + verified.independent
}

/** `lot finding --round <n>`: within the cap or its go-ahead, else one of the independent review's rounds (N3). */
function findingRefusal(params: {
	folder: string
	round: number
	story: RoundStory
}): RoundRefusal {
	const { folder, round, story } = params
	const verb = verbPrefix('finding')
	const cap = beyondCapRefusal({ verb, folder, round, riskCap: riskCapOf({ folder }) })
	if (cap === undefined) return undefined
	const last = story.snapshots.at(-1) ?? 0
	const running = story.open.some(
		(start) =>
			start.station === 'independent-reviewer' &&
			isIndependentAfter({ folder, last, at: start.at }),
	)
	const count = completedIndependentAfter({ folder, story, last }).length + (running ? 1 : 0)
	if (count === 0 || round <= last) return cap
	if (round <= last + count) return undefined
	return fillMessage({
		template: ROUND_REFUSALS.beyondIndependent,
		values: { verb, round: String(round), last: String(last), count: String(count) },
	})
}

/** `reviewer --round <n>`: the highest snapshot round, not yet run by a completed reviewer. */
function reviewerRefusal(params: {
	folder: string
	round: number
	story: RoundStory
}): RoundRefusal {
	const { folder, round, story } = params
	const highest = story.snapshots.at(-1)
	if (highest !== round)
		return fillMessage({
			template: ROUND_REFUSALS.notCurrent,
			values: {
				verb: STATION_VERB,
				round: String(round),
				highest: String(highest ?? NO_ROUND_YET),
			},
		})
	const reviewed = lastCompleted({ ends: story.ends, station: 'reviewer', round })
	return (
		passedRoundRefusal({ folder, story, end: reviewed }) ?? runAlreadyRefusal({ end: reviewed })
	)
}

/** `fixer --round <n>`: after a completed reviewer of the highest reviewed round, once per completed run after it (N2). */
function fixerRefusal(params: { folder: string; round: number; story: RoundStory }): RoundRefusal {
	const { folder, round, story } = params
	const reviewed = lastCompleted({ ends: story.ends, station: 'reviewer', round })
	if (reviewed === undefined)
		return fillMessage({
			template: ROUND_REFUSALS.noReviewer,
			values: { station: 'fixer', round: String(round) },
		})
	const notReviewed = notHighestReviewedRefusal({ round, story })
	if (notReviewed !== undefined) return notReviewed
	const passed = passedRoundRefusal({ folder, story, end: reviewed })
	if (passed !== undefined) return passed
	return runAlreadyRefusal({
		end: lastCompleted({ ends: endsAfter({ story, end: reviewed }), station: 'fixer', round }),
	})
}

/** The refusal of a round below the highest completed reviewer round (a later round was already reviewed). */
function notHighestReviewedRefusal(params: { round: number; story: RoundStory }): RoundRefusal {
	const { round, story } = params
	const highest = highestReviewedRound({
		ends: story.ends.map((end) => ({
			station: end.station,
			round: end.round,
			completed: isCompleted(end),
		})),
	})
	if (!isSupersededRound({ round, highest })) return undefined
	return fillMessage({
		template: ROUND_REFUSALS.notReviewed,
		values: { verb: STATION_VERB, round: String(round), highest: String(highest) },
	})
}

/** `adjudicator --round <n>`: after a completed reviewer, the last completed fixer end after it disagreed (N2); once per completed run. */
function adjudicatorRefusal(params: {
	folder: string
	round: number
	story: RoundStory
}): RoundRefusal {
	const { folder, round, story } = params
	const reviewed = lastCompleted({ ends: story.ends, station: 'reviewer', round })
	if (reviewed === undefined)
		return fillMessage({
			template: ROUND_REFUSALS.noReviewer,
			values: { station: 'adjudicator', round: String(round) },
		})
	const notReviewed = notHighestReviewedRefusal({ round, story })
	if (notReviewed !== undefined) return notReviewed
	const passed = passedRoundRefusal({ folder, story, end: reviewed })
	if (passed !== undefined) return passed
	const after = endsAfter({ story, end: reviewed })
	const fixed = lastCompleted({ ends: after, station: 'fixer', round })
	if (fixed?.verdict !== 'disagreed')
		return fillMessage({
			template: ROUND_REFUSALS.noDisagreement,
			values: { round: String(round) },
		})
	return runAlreadyRefusal({ end: lastCompleted({ ends: after, station: 'adjudicator', round }) })
}

/**
 * The refusal of a round whose last completed reviewer end carries no word of the reviewer's row (the round was
 * passed): it names the next round's legal step, never a command that would be refused; undefined for an own word.
 */
function passedRoundRefusal(params: {
	folder: string
	story: RoundStory
	end: RoundEnd | undefined
}): RoundRefusal {
	const { folder, story, end } = params
	if (end?.round === undefined || isOwnWord({ station: end.station, verdict: end.verdict }))
		return undefined
	const next = end.round + 1
	return fillMessage({
		template: ROUND_REFUSALS.passedRound,
		values: {
			verb: STATION_VERB,
			round: String(end.round),
			ended: endedLineOf({ verdict: end.verdict }),
			next: String(next),
			route: nextRoundRouteOf({ folder, story, round: next }),
		},
	})
}

/** The legal step of a round after a passed one: its reviewer start, the cap line asking its go-ahead, or its snapshot. */
function nextRoundRouteOf(params: { folder: string; story: RoundStory; round: number }): string {
	const { folder, story, round } = params
	const values = { name: folder, round: String(round), station: 'reviewer' }
	if (story.snapshots.includes(round))
		return fillMessage({
			template: `${STATION_NEXT_COMMANDS.start}${STATION_NEXT_COMMANDS.round}`,
			values,
		})
	return (
		beyondCapBodyOf({ folder, round, riskCap: riskCapOf({ folder }) }) ??
		fillMessage({ template: STATION_NEXT_COMMANDS.snapshot, values })
	)
}

/** The `run already` line of a completed end; undefined without one. */
function runAlreadyRefusal(params: { end: RoundEnd | undefined }): RoundRefusal {
	const { end } = params
	if (end === undefined || end.round === undefined) return undefined
	return fillMessage({
		template: ROUND_REFUSALS.runAlready,
		values: { verb: STATION_VERB, round: String(end.round), station: end.station, at: end.at },
	})
}

/** A station run completed: its end counts by the walk's rule (`isEnded`, N1). */
function isCompleted(end: RoundEnd): boolean {
	return isEnded({ verdict: end.verdict, exit: end.exit })
}

/** The last completed end of a station in a round. */
function lastCompleted(params: {
	ends: readonly RoundEnd[]
	station: string
	round: number
}): RoundEnd | undefined {
	const { ends, station, round } = params
	return lastCompletedOf({
		ends: ends.filter((end) => end.station === station && end.round === round),
		completed: isCompleted,
	})
}

/** The ends after `end` in the story's order. */
function endsAfter(params: { story: RoundStory; end: RoundEnd }): RoundEnd[] {
	return params.story.ends.slice(params.story.ends.indexOf(params.end) + 1)
}

/** The last `independent-reviewer` end of the story. */
function lastIndependentEnd(story: RoundStory): RoundEnd | undefined {
	return story.ends.filter((end) => end.station === 'independent-reviewer').at(-1)
}

/** The completed `independent-reviewer` ends after the snapshot of round `last` (every one without a snapshot). */
function completedIndependentAfter(params: {
	folder: string
	story: RoundStory
	last: number
}): RoundEnd[] {
	const { folder, last } = params
	return params.story.ends.filter(
		(end) =>
			end.station === 'independent-reviewer' &&
			isCompleted(end) &&
			isIndependentAfter({ folder, last, at: end.at }),
	)
}

/**
 * Whether a time is strictly after the snapshot of round `last` (a tie is not after, as the card reads it); every time
 * is after round 0 (no snapshot), none when the snapshot's time does not read.
 */
function isIndependentAfter(params: { folder: string; last: number; at: string }): boolean {
	if (params.last === 0) return true
	const snapshotTime = snapshotTimeOf({ lotFolder: params.folder, round: params.last })
	return snapshotTime !== null && Date.parse(params.at) > Date.parse(snapshotTime)
}

/** The folder's station ends (one per run, in file order), its open starts and its snapshot rounds. */
function readRoundStory(params: { folder: string }): RoundStory {
	const { events, runs } = pairRuns({
		events: readEvents({ file: join(params.folder, STORE_FILES.events) }).events,
	})
	const starts = startsByRun({ runs })
	const ends: RoundEnd[] = []
	const open: OpenRoundStart[] = []
	for (const run of runs)
		if (
			run.start?.kind === 'station.start' &&
			run.end === undefined &&
			typeof run.start.station === 'string'
		)
			open.push({ station: run.start.station, at: run.start.at })
	for (const event of events) {
		if (event.kind !== 'station.end' || typeof event.station !== 'string') continue
		const start = startOf({ starts, event })
		ends.push({
			station: event.station,
			round: pairedKeyOf({ event, start }).round,
			verdict: STATION_VERDICTS.find((known) => known === event.verdict),
			exit: typeof event.exit === 'number' ? event.exit : undefined,
			at: event.at,
		})
	}
	return { ends, open, snapshots: snapshotRounds(params.folder) }
}

/**
 * What set the cap a beyond-cap refusal names (D30): `effort <e>`, or `effort <e>, risk class <c>` when a class above
 * the effort's raised it; empty without an effort (its refusal names none).
 */
function capSourceOf(params: { riskCap: RiskCap }): string {
	const { effort, class: riskClass, raisedBy } = params.riskCap
	if (effort === undefined) return ''
	return fillMessage({
		template: raisedBy === undefined ? CAP_SOURCE_EFFORT : CAP_SOURCE_EFFORT_CLASS,
		values: { effort, class: riskClass ?? '' },
	})
}
