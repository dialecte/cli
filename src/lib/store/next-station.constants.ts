import { RECORD_CHECKS } from './station-records.constants.ts'

import type { BriefEffort } from './brief.types.ts'
import type { CheckName, StationName, StationVerdict } from './next-station.types.ts'
import type { LotStateName } from './store.types.ts'

/** The loop's seven stations (33 section 7). Any other name is shown, never placed. */
export const STATION_NAMES = [
	'test-writer',
	'test-reviewer',
	'implementer',
	'reviewer',
	'fixer',
	'adjudicator',
	'independent-reviewer',
] as const

/** The stations whose ends carry a `--step`. */
export const STEP_STATIONS: readonly StationName[] = ['test-writer', 'test-reviewer', 'implementer']

/** The stations whose ends carry a `--round`. */
export const ROUND_STATIONS = [
	'reviewer',
	'fixer',
	'adjudicator',
] as const satisfies readonly StationName[]

/** The checks a worktree keeps one record of per gate mode (`records` mode): a later green one covers earlier claims. */
export const RECORD_GATE_CHECKS: readonly CheckName[] = RECORD_CHECKS.map(({ check }) => check)

/** The stations that edit the tree: the full gate must come after the last of them. */
export const EDIT_STATIONS: readonly StationName[] = ['test-writer', 'implementer', 'fixer']

/** The review rounds of an effort; an undefined effort allows 1 and every round above it needs a go-ahead. */
export const REVIEW_ROUND_CAPS: Record<BriefEffort, number> = { low: 1, medium: 2, high: 3 }

/** The cap of a lot whose effort is not known. */
export const UNKNOWN_EFFORT_CAP = 1

/** The lot states that answer without a station walk (row 1). */
export const STATIONLESS_STATES = [
	'committed',
	'canceled',
	'failed',
	'ready',
] as const satisfies readonly LotStateName[]

/** The verdicts that leave a station to run again: its end is not "ended". */
export const AGAIN_VERDICTS: readonly StationVerdict[] = ['failed', 'limit']

/** A test review that sends the tests back this many times asks the person. */
export const TEST_REVIEW_BACK_LIMIT = 3

/** The backs that send the tests to the test-writer again (the limit's own back asks the person). */
export const TEST_REVIEW_BACK_MAX = TEST_REVIEW_BACK_LIMIT - 1

/** The fragments of a line that says how an end ended: without a verdict, or with the word it carries (`{verdict}`). */
export const ENDED_FRAGMENTS = {
	withoutVerdict: 'without a verdict',
	withVerdict: 'with {verdict}',
} as const

/** The `why` lines, templates with `{id}`, `{state}`, `{station}`, `{at}`, `{run}`, `{step}`, `{round}`, `{n}`, `{cap}`, `{verdict}`, `{max}`, `{limit}`, `{exit}`, `{edit}`, `{ended}`, `{subject}`, `{next}`, `{why}`. */
export const NEXT_STATION_WHY = {
	lotState: 'lot {state}',
	questionOpen: 'question {id} open',
	running: '{station} running since {at} (run {run})',
	noTest: 'step {step}: no test written',
	redNotProved: 'test-writer step {step} ended, red not proved',
	testsNotReviewed: 'step {step}: tests not reviewed',
	otherTestsApproved:
		'step {step}: the review approved other tests than the red read, a new tdd red is needed',
	testReviewBack: 'test review back {n} of {max}',
	testReviewBackLimit: 'test review back {limit} times',
	notImplemented: 'step {step}: tests approved, not implemented',
	notImplementedLow: 'step {step}: red proved, not implemented',
	revisedGreenAsked:
		'step {step}: revised after implementation, a passing whole tdd green closes it',
	revisedGreenFailed:
		'step {step}: the whole tdd green failed after the revision (a red case of this step or of a later one), the implementer repairs it',
	revisedWindowClosed:
		'step {step}: revised after implementation, then {edit}: an implementer run closes it',
	testWrong: 'the implementer says a test is wrong',
	claimUnchecked: 'implementer step {step} ended, claim unchecked',
	claimAfterNamedGreen: '{why}; the last tdd green named its tests',
	redWindowClosed:
		'test-writer step {step} ended, red not proved; the {edit} after it closed its window',
	claimWindowClosed:
		'implementer step {step} ended, claim unchecked; the {edit} after it closed its window',
	independentClaimWindowClosed:
		'independent review fixer ended, claim unchecked; the {edit} after it closed its window',
	stationAgain: '{station} again: {verdict}',
	stationAgainExit: '{station} again: exit {exit}',
	roundPassed: 'reviewer round {round} ended {ended}: round {next} reviews the tree',
	judgedAgain: '{subject} ended {ended}: run it again',
	notSnapshot: 'round {round} not snapshot',
	notReviewed: 'round {round} snapshot, not reviewed',
	reviewerFix: 'reviewer round {round}: fix-then-repass',
	fixerDisagreed: 'fixer round {round}: disagreed',
	fixerClaimUnchecked: 'fixer round {round} ended, claim unchecked',
	roundCap: 'round cap {cap} reached',
	noFullGate: 'review approved, no full gate after the last edit',
	noContrib: 'full gate passed, contrib not run',
	noIndependent: 'no independent review after the full gate',
	independentFix: 'independent review: fix-then-repass',
	independentFixerClaimUnchecked: 'independent review fixer ended, claim unchecked',
	noFastGate: 'review approved, no fast gate after the last edit',
	noIndependentSinceEdit: 'no independent review after the last edit',
	notLanded: 'review approved: land the lot',
	noHandover: 'no hand-over written',
	handoverWritten: 'hand-over written',
	noStationRecorded: 'no station recorded: record them with lot station',
	noStepRecords: "the worktree's cli records no steps",
} as const
