/**
 * The one reader of the review rounds a lot may take (A4): the cap and its go-ahead rows, the current round, a round
 * used once by a completed run, the adjudicator after a disagreement, the independent review's rounds; and the rounds
 * that verified something, which a ledger fix may name (A5). Files only: no git, no process.
 */
import { join } from 'node:path'

import { pairRuns } from '../events/pair-runs.ts'
import { readEvents } from '../events/read-events.ts'
import { STATION_VERDICTS } from '../events/station-event.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { riskCapOf } from '../risk/risk-records.ts'
import { ROUND_STATIONS } from '../store/next-station.constants.ts'
import { asksIndependentFix, isEnded } from '../store/next-station.ts'
import { reopenRoundsOf } from '../store/reopen-state.ts'
import { readBeyondCapRows, snapshotTimeOf } from '../store/station-records.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { verbPrefix } from './review-round-verbs.ts'
import {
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

import type { LotEvent } from '../events/event.types.ts'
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
	if (station === 'reviewer') return reviewerRefusal({ round, story })
	if (station === 'fixer') return fixerRefusal({ round, story })
	return adjudicatorRefusal({ round, story })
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
	const { verb, folder, round, riskCap } = params
	if (round <= riskCap.cap || hasGoAheadRow({ folder, round })) return undefined
	// a reopen round sits outside the cap (RW-1 4.3)
	if (reopenRoundsOf({ folder }).includes(round)) return undefined
	return fillMessage({
		template: riskCap.effort === undefined ? CAP_REFUSALS.noEffort : CAP_REFUSALS.beyondCap,
		values: {
			verb,
			round: String(round),
			cap: String(riskCap.cap),
			capSource: capSourceOf({ riskCap }),
			folder,
		},
	})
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
function reviewerRefusal(params: { round: number; story: RoundStory }): RoundRefusal {
	const { round, story } = params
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
	return runAlreadyRefusal({ end: lastCompleted({ ends: story.ends, station: 'reviewer', round }) })
}

/** `fixer --round <n>`: after a completed reviewer of the highest reviewed round, once per completed run after it (N2). */
function fixerRefusal(params: { round: number; story: RoundStory }): RoundRefusal {
	const { round, story } = params
	const reviewed = lastCompleted({ ends: story.ends, station: 'reviewer', round })
	if (reviewed === undefined)
		return fillMessage({
			template: ROUND_REFUSALS.noReviewer,
			values: { station: 'fixer', round: String(round) },
		})
	const highest = Math.max(
		...story.ends.flatMap((end) =>
			end.station === 'reviewer' && end.round !== undefined && isCompleted(end) ? [end.round] : [],
		),
	)
	if (highest !== round)
		return fillMessage({
			template: ROUND_REFUSALS.notReviewed,
			values: { verb: STATION_VERB, round: String(round), highest: String(highest) },
		})
	return runAlreadyRefusal({
		end: lastCompleted({ ends: endsAfter({ story, end: reviewed }), station: 'fixer', round }),
	})
}

/** `adjudicator --round <n>`: after a completed reviewer, the last fixer end after it disagreed (N2); once per completed run. */
function adjudicatorRefusal(params: { round: number; story: RoundStory }): RoundRefusal {
	const { round, story } = params
	const reviewed = lastCompleted({ ends: story.ends, station: 'reviewer', round })
	if (reviewed === undefined)
		return fillMessage({
			template: ROUND_REFUSALS.noReviewer,
			values: { station: 'adjudicator', round: String(round) },
		})
	const after = endsAfter({ story, end: reviewed })
	const fixed = after.filter((end) => end.station === 'fixer' && end.round === round).at(-1)
	if (fixed?.verdict !== 'disagreed')
		return fillMessage({
			template: ROUND_REFUSALS.noDisagreement,
			values: { round: String(round) },
		})
	return runAlreadyRefusal({ end: lastCompleted({ ends: after, station: 'adjudicator', round }) })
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
	const { station, round } = params
	return params.ends
		.filter((end) => end.station === station && end.round === round && isCompleted(end))
		.at(-1)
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
	const starts = new Map<string, LotEvent>()
	for (const run of runs) if (run.start !== undefined) starts.set(run.run, run.start)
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
		const start = typeof event.run === 'string' ? starts.get(event.run) : undefined
		ends.push({
			station: event.station,
			round: roundOf(event) ?? (start === undefined ? undefined : roundOf(start)),
			verdict: STATION_VERDICTS.find((known) => known === event.verdict),
			exit: typeof event.exit === 'number' ? event.exit : undefined,
			at: event.at,
		})
	}
	return { ends, open, snapshots: snapshotRounds(params.folder) }
}

/** The round an event names; undefined when it names none. */
function roundOf(event: LotEvent): number | undefined {
	return typeof event.round === 'number' ? event.round : undefined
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
