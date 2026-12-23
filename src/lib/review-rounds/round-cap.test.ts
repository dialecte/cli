/**
 * `roundRefusal` (LEH-SKW A4, nits N1-N3): the one reader of the rounds a station or a finding may take. Each station
 * rule (`--round` required, the current round, a round run once, the fixer after its reviewer, the adjudicator after
 * the last fixer's disagreement, past the cap without a go-ahead row), the completed-run rule (exit 0 or none, a
 * verdict other than `failed` or `limit`) and the independent review's bound on findings. Each case writes a whole lot
 * folder (identity effort, snapshots, station events, go-ahead rows) in a scratch store: files only.
 */
import { join } from 'node:path'

import { createStationLot } from '../../../test/lot-station-workspace.ts'
import { DECISION_DAY } from '../../../test/station-records-workspace.constants.ts'
import {
	playMoves,
	setIdentityEffort,
	timeAtSecond,
	writeLotBrief,
} from '../../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { appendDecision } from './decisions-file.ts'
import { roundRefusal } from './round-cap.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type { Move } from '../../../test/station-records-workspace.types.ts'
import type { RoundAsker } from './round-cap.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Effort = 'low' | 'medium' | 'high'

/** What a case expects: allowed, one exact line, or a refusal of the verb (the design gives it no text). */
type Expected =
	| { allowed: true }
	| { line: string }
	| { refusedStartingWith: string }
	| { matching: RegExp }

type Case = {
	title: string
	/** The identity's effort (default `medium`: cap 2). */
	effort?: Effort
	moves?: Move[]
	/** Rounds named by a go-ahead row of `decisions.md`. */
	goAheads?: number[]
	station: RoundAsker
	round: number | undefined
	expected: Expected
}

/** The ISO time a move's station run ended at: the move at `index` of the story ends at its second second. */
function endOfMove(index: number): string {
	return timeAtSecond(2 + 2 * index)
}

/** What `roundRefusal` must answer for `expected`: undefined, the line, or a line of the verb. */
function answerOf(expected: Expected): unknown {
	if ('allowed' in expected) return undefined
	if ('line' in expected) return expected.line
	if ('matching' in expected) return expect.stringMatching(expected.matching)
	return expect.stringMatching(new RegExp(`^${expected.refusedStartingWith}\\S`))
}

/** The lot folder of a case. */
function lotOf(row: Partial<Case>): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: row.effort ?? 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	if (row.moves) playMoves({ lot, moves: row.moves })
	for (const round of row.goAheads ?? [])
		appendDecision({
			path: join(lot.lotFolder, 'decisions.md'),
			title: lot.name,
			decision: `round ${round} beyond the cap of 2: one more round`,
			by: 'person-a',
			when: DECISION_DAY,
		})
	return lot
}

/** The refusal of a round above the cap, its verb first; `<lot>` is the lot's name or its folder. */
function beyondCapLines(params: {
	verb: string
	lot: StationLot
	round: number
	cap: number
	effort: Effort
}): string[] {
	return [params.lot.name, params.lot.lotFolder].map(
		(lot) =>
			`${params.verb}: round ${params.round} is beyond the cap of ${params.cap} (effort ${params.effort}): a further round needs lot snapshot ${lot} --round ${params.round} --beyond-cap --by <person> --reason <text>, from the main checkout`,
	)
}

const SNAPSHOTS_1_2: Move[] = [{ snapshot: 1 }, { snapshot: 2 }]
const SNAPSHOTS_1_3: Move[] = [{ snapshot: 1 }, { snapshot: 2 }, { snapshot: 3 }]

const REVIEW_1_FIX: Move = { station: 'reviewer', round: 1, verdict: 'fix-then-repass' }

/** Station rows whose answer is fixed text or allowed (no cap line, which names the lot). */
const STATION_CASES: Case[] = [
	// reviewer
	{
		title: 'reviewer without --round -> required',
		moves: [{ snapshot: 1 }],
		station: 'reviewer',
		round: undefined,
		expected: { line: 'lot station: --round <n> is required for reviewer' },
	},
	{
		title: 'reviewer --round 1, round 1 the highest snapshot, no reviewer run -> allowed',
		moves: [{ snapshot: 1 }],
		station: 'reviewer',
		round: 1,
		expected: { allowed: true },
	},
	{
		title: 'reviewer --round 1 while round 2 is the highest snapshot -> not the current round',
		moves: SNAPSHOTS_1_2,
		station: 'reviewer',
		round: 1,
		expected: { line: 'lot station: round 1 is not the current round (highest snapshot round 2)' },
	},
	{
		title: 'reviewer --round 2 above the highest snapshot round 1 -> not the current round',
		moves: [{ snapshot: 1 }],
		station: 'reviewer',
		round: 2,
		expected: { line: 'lot station: round 2 is not the current round (highest snapshot round 1)' },
	},
	{
		title:
			'reviewer --round 1 after a completed reviewer run of round 1 -> run already, its end time named',
		moves: [{ snapshot: 1 }, REVIEW_1_FIX],
		station: 'reviewer',
		round: 1,
		expected: {
			line: `lot station: round 1 was run already (reviewer completed at ${endOfMove(1)})`,
		},
	},
	{
		title:
			'reviewer --round 1 after a reviewer end of round 1 with no verdict and no exit -> passed: round 2 is next, its snapshot named',
		moves: [{ snapshot: 1 }, { station: 'reviewer', round: 1 }],
		station: 'reviewer',
		round: 1,
		expected: {
			matching:
				/^lot station: round 1 was passed \(.+\); round 2 is next: dialecte lot snapshot \S+ --round 2$/,
		},
	},
	{
		title:
			'pin: reviewer --round 1 after a reviewer end of round 1 with approve (its own word) -> completed: run already',
		moves: [{ snapshot: 1 }, { station: 'reviewer', round: 1, verdict: 'approve' }],
		station: 'reviewer',
		round: 1,
		expected: {
			line: `lot station: round 1 was run already (reviewer completed at ${endOfMove(1)})`,
		},
	},
	{
		title:
			'reviewer --round 1 after a reviewer end of round 1 with an explicit exit 0 -> completed: run already',
		moves: [
			{ snapshot: 1 },
			{ station: 'reviewer', round: 1, verdict: 'fix-then-repass', exit: 0 },
		],
		station: 'reviewer',
		round: 1,
		expected: {
			line: `lot station: round 1 was run already (reviewer completed at ${endOfMove(1)})`,
		},
	},
	{
		title:
			'reviewer --round 1 after a reviewer end of round 1 with verdict failed -> not completed: allowed',
		moves: [{ snapshot: 1 }, { station: 'reviewer', round: 1, verdict: 'failed' }],
		station: 'reviewer',
		round: 1,
		expected: { allowed: true },
	},
	{
		title:
			'reviewer --round 1 after a reviewer end of round 1 with verdict limit -> not completed: allowed',
		moves: [{ snapshot: 1 }, { station: 'reviewer', round: 1, verdict: 'limit' }],
		station: 'reviewer',
		round: 1,
		expected: { allowed: true },
	},
	{
		title:
			'reviewer --round 1 after a reviewer end of round 1 with exit 1 -> not completed: allowed',
		moves: [{ snapshot: 1 }, { station: 'reviewer', round: 1, verdict: 'approve', exit: 1 }],
		station: 'reviewer',
		round: 1,
		expected: { allowed: true },
	},
	{
		title:
			'reviewer --round 1 while a reviewer of round 1 is still running (no end) -> not completed: allowed',
		moves: [{ snapshot: 1 }, { open: 'reviewer', round: 1 }],
		station: 'reviewer',
		round: 1,
		expected: { allowed: true },
	},
	{
		title: 'reviewer --round 3 past the cap of 2 with its go-ahead row -> allowed',
		moves: SNAPSHOTS_1_3,
		goAheads: [3],
		station: 'reviewer',
		round: 3,
		expected: { allowed: true },
	},
	// fixer
	{
		title: 'fixer without --round, no independent review asking a fix -> required',
		moves: [{ snapshot: 1 }, REVIEW_1_FIX],
		station: 'fixer',
		round: undefined,
		expected: { line: 'lot station: --round <n> is required for fixer' },
	},
	{
		title:
			'fixer without --round after an independent review asking a fix (followsIndependentFix) -> allowed',
		moves: [...SNAPSHOTS_1_2, { station: 'independent-reviewer', verdict: 'fix-then-repass' }],
		station: 'fixer',
		round: undefined,
		expected: { allowed: true },
	},
	{
		title: 'fixer --round 1 after a completed reviewer run of round 1 -> allowed',
		moves: [{ snapshot: 1 }, REVIEW_1_FIX],
		station: 'fixer',
		round: 1,
		expected: { allowed: true },
	},
	{
		title: 'fixer --round 1 with no reviewer run of round 1 -> refused',
		moves: [{ snapshot: 1 }],
		station: 'fixer',
		round: 1,
		expected: { refusedStartingWith: 'lot station: ' },
	},
	{
		title:
			'fixer --round 1 after a reviewer end of round 1 with verdict failed only -> refused (no completed reviewer run)',
		moves: [{ snapshot: 1 }, { station: 'reviewer', round: 1, verdict: 'failed' }],
		station: 'fixer',
		round: 1,
		expected: { refusedStartingWith: 'lot station: ' },
	},
	{
		title:
			'fixer --round 1 while round 2 has a completed reviewer run too -> refused (not the highest such round)',
		moves: [
			{ snapshot: 1 },
			REVIEW_1_FIX,
			{ snapshot: 2 },
			{ station: 'reviewer', round: 2, verdict: 'fix-then-repass' },
		],
		station: 'fixer',
		round: 1,
		expected: { refusedStartingWith: 'lot station: ' },
	},
	{
		title:
			"fixer --round 1 after a completed fixer run of round 1 after the round's reviewer -> run already (N2)",
		moves: [{ snapshot: 1 }, REVIEW_1_FIX, { station: 'fixer', round: 1, verdict: 'fixed' }],
		station: 'fixer',
		round: 1,
		expected: {
			line: `lot station: round 1 was run already (fixer completed at ${endOfMove(2)})`,
		},
	},
	{
		title: 'fixer --round 1 after a fixer end of round 1 with verdict failed -> allowed again',
		moves: [{ snapshot: 1 }, REVIEW_1_FIX, { station: 'fixer', round: 1, verdict: 'failed' }],
		station: 'fixer',
		round: 1,
		expected: { allowed: true },
	},
	// adjudicator
	{
		title: 'adjudicator without --round -> required',
		moves: [{ snapshot: 1 }, REVIEW_1_FIX, { station: 'fixer', round: 1, verdict: 'disagreed' }],
		station: 'adjudicator',
		round: undefined,
		expected: { line: 'lot station: --round <n> is required for adjudicator' },
	},
	{
		title:
			'adjudicator --round 1 after a completed reviewer run and a fixer end disagreed -> allowed',
		moves: [{ snapshot: 1 }, REVIEW_1_FIX, { station: 'fixer', round: 1, verdict: 'disagreed' }],
		station: 'adjudicator',
		round: 1,
		expected: { allowed: true },
	},
	{
		title: 'adjudicator --round 1 after a fixer end fixed -> needs the disagreement',
		moves: [{ snapshot: 1 }, REVIEW_1_FIX, { station: 'fixer', round: 1, verdict: 'fixed' }],
		station: 'adjudicator',
		round: 1,
		expected: {
			line: "lot station: adjudicator for round 1 needs the fixer's disagreement in round 1",
		},
	},
	{
		title: 'adjudicator --round 1 with no fixer end at all -> needs the disagreement',
		moves: [{ snapshot: 1 }, REVIEW_1_FIX],
		station: 'adjudicator',
		round: 1,
		expected: {
			line: "lot station: adjudicator for round 1 needs the fixer's disagreement in round 1",
		},
	},
	{
		title:
			'adjudicator --round 1 whose last fixer end after the reviewer is not disagreed (an earlier one was) -> needs the disagreement (N2)',
		moves: [
			{ snapshot: 1 },
			REVIEW_1_FIX,
			{ station: 'fixer', round: 1, verdict: 'disagreed' },
			{ station: 'fixer', round: 1, verdict: 'fixed' },
		],
		station: 'adjudicator',
		round: 1,
		expected: {
			line: "lot station: adjudicator for round 1 needs the fixer's disagreement in round 1",
		},
	},
	{
		title:
			'adjudicator --round 1 with a disagreement but no completed reviewer run of round 1 -> refused',
		moves: [
			{ snapshot: 1 },
			{ station: 'reviewer', round: 1, verdict: 'limit' },
			{ station: 'fixer', round: 1, verdict: 'disagreed' },
		],
		station: 'adjudicator',
		round: 1,
		expected: { refusedStartingWith: 'lot station: ' },
	},
	{
		title:
			'adjudicator --round 1 whose fixer disagreed before the completed reviewer run (reviewer limit, fixer disagreed, reviewer completes) -> needs the disagreement',
		moves: [
			{ snapshot: 1 },
			{ station: 'reviewer', round: 1, verdict: 'limit' },
			{ station: 'fixer', round: 1, verdict: 'disagreed' },
			REVIEW_1_FIX,
		],
		station: 'adjudicator',
		round: 1,
		expected: {
			line: "lot station: adjudicator for round 1 needs the fixer's disagreement in round 1",
		},
	},
	{
		title: 'adjudicator --round 1 after a completed adjudicator run of round 1 -> run already',
		moves: [
			{ snapshot: 1 },
			REVIEW_1_FIX,
			{ station: 'fixer', round: 1, verdict: 'disagreed' },
			{ station: 'adjudicator', round: 1, verdict: 'fixed' },
		],
		station: 'adjudicator',
		round: 1,
		expected: {
			line: `lot station: round 1 was run already (adjudicator completed at ${endOfMove(3)})`,
		},
	},
	{
		title: 'adjudicator --round 1 after an adjudicator end with verdict limit -> allowed again',
		moves: [
			{ snapshot: 1 },
			REVIEW_1_FIX,
			{ station: 'fixer', round: 1, verdict: 'disagreed' },
			{ station: 'adjudicator', round: 1, verdict: 'limit' },
		],
		station: 'adjudicator',
		round: 1,
		expected: { allowed: true },
	},
	// independent-reviewer
	{
		title: 'independent-reviewer without a round -> allowed (no round)',
		moves: SNAPSHOTS_1_2,
		station: 'independent-reviewer',
		round: undefined,
		expected: { allowed: true },
	},
]

/** Findings: the cap, its go-ahead rows and the independent review's rounds (N3: completed runs plus one running). */
const FINDING_CASES: Case[] = [
	{
		title: 'finding round 2 at the cap of 2, no snapshot -> allowed',
		station: 'finding',
		round: 2,
		expected: { allowed: true },
	},
	{
		title: 'finding round 3 past the cap of 2 named by a go-ahead row -> allowed',
		moves: SNAPSHOTS_1_2,
		goAheads: [3],
		station: 'finding',
		round: 3,
		expected: { allowed: true },
	},
	{
		title:
			'finding round 3 after snapshots 1-2 and one completed independent review after round 2 -> allowed',
		moves: [...SNAPSHOTS_1_2, { station: 'independent-reviewer', verdict: 'approve' }],
		station: 'finding',
		round: 3,
		expected: { allowed: true },
	},
	{
		title:
			'finding round 4 after snapshots 1-2 and one completed independent review -> beyond the independent rounds',
		moves: [...SNAPSHOTS_1_2, { station: 'independent-reviewer', verdict: 'approve' }],
		station: 'finding',
		round: 4,
		expected: {
			line: "lot finding: round 4 is beyond the independent review's rounds (2 + 1 independent passes)",
		},
	},
	{
		title:
			'finding round 3 after snapshots 1-2 and an independent review still running -> allowed (N3: one for the running pass)',
		moves: [...SNAPSHOTS_1_2, { open: 'independent-reviewer' }],
		station: 'finding',
		round: 3,
		expected: { allowed: true },
	},
	{
		title: 'finding round 4 after one completed and one running independent review -> allowed',
		moves: [
			...SNAPSHOTS_1_2,
			{ station: 'independent-reviewer', verdict: 'fix-then-repass' },
			{ open: 'independent-reviewer' },
		],
		station: 'finding',
		round: 4,
		expected: { allowed: true },
	},
	{
		title:
			'finding round 5 after one completed and one running independent review -> beyond (2 + 2 independent passes)',
		moves: [
			...SNAPSHOTS_1_2,
			{ station: 'independent-reviewer', verdict: 'fix-then-repass' },
			{ open: 'independent-reviewer' },
		],
		station: 'finding',
		round: 5,
		expected: {
			line: "lot finding: round 5 is beyond the independent review's rounds (2 + 2 independent passes)",
		},
	},
]

/** Findings past the cap whose line may be either the cap's or the independent bound's (no independent pass counts). */
type BeyondCase = { title: string; moves: Move[]; round: number }

const FINDING_BEYOND_CASES: BeyondCase[] = [
	{
		title: 'finding round 3 past the cap of 2 after snapshots 1-2, no independent review',
		moves: SNAPSHOTS_1_2,
		round: 3,
	},
	{
		title:
			'finding round 3 past the cap, an independent review ended before round 2 snapshot (not counted)',
		moves: [
			{ snapshot: 1 },
			{ station: 'independent-reviewer', verdict: 'approve' },
			{ snapshot: 2 },
		],
		round: 3,
	},
	{
		title:
			'finding round 3 past the cap, an independent review after round 2 ended with verdict failed (not completed)',
		moves: [...SNAPSHOTS_1_2, { station: 'independent-reviewer', verdict: 'failed' }],
		round: 3,
	},
]

/** N3: only an independent-reviewer run started and not ended counts as a running pass; another open station never does. */
const FINDING_OPEN_STATION_CASES: BeyondCase[] = [
	{
		title:
			'finding round 3 past the cap, a reviewer --round 2 started after round 2 snapshot, not ended',
		moves: [...SNAPSHOTS_1_2, { open: 'reviewer', round: 2 }],
		round: 3,
	},
	{
		title: 'finding round 3 past the cap, a test-writer started after round 2 snapshot, not ended',
		moves: [...SNAPSHOTS_1_2, { open: 'test-writer' }],
		round: 3,
	},
]

describe('roundRefusal - the station rules', { timeout: STORE_CASE_TIMEOUT }, () => {
	for (const row of [...STATION_CASES, ...FINDING_CASES])
		it(`${row.title}`, () => {
			const lot = lotOf(row)

			expect(
				roundRefusal({ folder: lot.lotFolder, station: row.station, round: row.round }),
			).toEqual(answerOf(row.expected))
		})
})

describe(
	'roundRefusal - past the cap without a go-ahead row',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		type CapCase = {
			title: string
			station: RoundAsker
			moves: Move[]
			round: number
			effort: Effort
			cap: number
		}

		const CAP_CASES: CapCase[] = [
			{
				title: 'reviewer --round 3, round 3 the highest snapshot, cap 2 (effort medium)',
				station: 'reviewer',
				moves: SNAPSHOTS_1_3,
				round: 3,
				effort: 'medium',
				cap: 2,
			},
			{
				title: 'reviewer --round 2, round 2 the highest snapshot, cap 1 (effort low)',
				station: 'reviewer',
				moves: SNAPSHOTS_1_2,
				round: 2,
				effort: 'low',
				cap: 1,
			},
			{
				title: 'fixer --round 3 after a completed reviewer run of round 3, cap 2',
				station: 'fixer',
				moves: [...SNAPSHOTS_1_3, { station: 'reviewer', round: 3, verdict: 'fix-then-repass' }],
				round: 3,
				effort: 'medium',
				cap: 2,
			},
			{
				title: 'adjudicator --round 3 after the round-3 reviewer and a fixer disagreed, cap 2',
				station: 'adjudicator',
				moves: [
					...SNAPSHOTS_1_3,
					{ station: 'reviewer', round: 3, verdict: 'fix-then-repass' },
					{ station: 'fixer', round: 3, verdict: 'disagreed' },
				],
				round: 3,
				effort: 'medium',
				cap: 2,
			},
		]

		for (const { title, station, moves, round, effort, cap } of CAP_CASES)
			it(`${title} -> the beyond-cap line of lot station`, () => {
				const lot = lotOf({ title, station, moves, round, effort, expected: { allowed: true } })

				expect(roundRefusal({ folder: lot.lotFolder, station, round })).toBeOneOf(
					beyondCapLines({ verb: 'lot station', lot, round, cap, effort }),
				)
			})

		for (const { title, moves, round } of FINDING_BEYOND_CASES)
			it(`${title} -> the beyond-cap line of lot finding (no independent pass counted)`, () => {
				const lot = lotOf({ title, station: 'finding', moves, round, expected: { allowed: true } })

				expect(roundRefusal({ folder: lot.lotFolder, station: 'finding', round })).toBeOneOf(
					beyondCapLines({ verb: 'lot finding', lot, round, cap: 2, effort: 'medium' }),
				)
			})

		for (const { title, moves, round } of FINDING_OPEN_STATION_CASES)
			it(`${title} -> the beyond-cap line of lot finding (an open station that is no independent review counts no pass)`, () => {
				const lot = lotOf({ moves })

				expect({
					line: roundRefusal({ folder: lot.lotFolder, station: 'finding', round }),
				}).toEqual({
					line: expect.toBeOneOf(
						beyondCapLines({ verb: 'lot finding', lot, round, cap: 2, effort: 'medium' }),
					),
				})
			})
	},
)

describe(
	'roundRefusal - a round start after a passed round (a reviewer end without its own word)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		type PassedCase = {
			title: string
			station: RoundAsker
			effort: Effort
			moves: Move[]
			/** The rest of the line after `round 2 is next: `, per spelling of the lot (its name, its folder). */
			nextOf: (lot: StationLot) => string[]
		}

		const PASSED =
			'lot station: round 1 was passed (reviewer ended with back, no reviewer word); round 2 is next: '
		const REVIEWER_BACK: Move = { station: 'reviewer', round: 1, verdict: 'back' }

		const PASSED_CASES: PassedCase[] = [
			{
				title:
					'E-R6: reviewer --round 1, round 2 not yet snapshot -> the snapshot of round 2 named',
				station: 'reviewer',
				effort: 'medium',
				moves: [{ snapshot: 1 }, REVIEWER_BACK],
				nextOf: (lot) =>
					[lot.name, lot.lotFolder].map((name) => `dialecte lot snapshot ${name} --round 2`),
			},
			{
				title:
					'E-R6: fixer --round 1, round 2 already snapshot -> the reviewer start of round 2 named',
				station: 'fixer',
				effort: 'medium',
				moves: [{ snapshot: 1 }, REVIEWER_BACK, { snapshot: 2 }],
				nextOf: (lot) =>
					[lot.name, lot.lotFolder].map(
						(name) => `dialecte lot station ${name} start reviewer --round 2`,
					),
			},
			{
				title:
					'E-R6: reviewer --round 1 on the cap (effort low: 1), round 2 beyond it -> the cap line of round 2, its go-ahead asked',
				station: 'reviewer',
				effort: 'low',
				moves: [{ snapshot: 1 }, REVIEWER_BACK],
				nextOf: (lot) =>
					[lot.name, lot.lotFolder].map(
						(name) =>
							`round 2 is beyond the cap of 1 (effort low): a further round needs lot snapshot ${name} --round 2 --beyond-cap --by <person> --reason <text>, from the main checkout`,
					),
			},
		]

		for (const { title, station, effort, moves, nextOf } of PASSED_CASES)
			it(title, () => {
				const lot = lotOf({ title, station, effort, moves, round: 1, expected: { allowed: true } })

				expect({ line: roundRefusal({ folder: lot.lotFolder, station, round: 1 }) }).toEqual({
					line: expect.toBeOneOf(nextOf(lot).map((next) => `${PASSED}${next}`)),
				})
			})
	},
)
