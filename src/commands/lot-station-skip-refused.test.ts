/**
 * `lot station skip` refused (NXT-1 D2, R7), exit 2 and nothing written (no `station-skips.jsonl`, no event): a signer
 * that is no person (the orchestrator, a lot session, a station), a person outside the main checkout, a station that is
 * not the walk's next or not skippable (an edit station, the independent reviewer), a step or round missing or not the
 * walk's, a reason missing, on two lines, over 200 characters or holding a forbidden word, and an open run of the
 * station.
 */
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

import { FIRST_WORD } from '../../test/forbidden-words-workspace.constants.ts'
import { configureMachine } from '../../test/forbidden-words-workspace.ts'
import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	workplaceOf,
} from '../../test/lot-station-workspace.ts'
import { judgingStation } from '../../test/runner-attestation.ts'
import { setIdentityEffort } from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const REASON = 'reviewed by hand with the lead'

type Row = {
	name: string
	/** Where the walk stops before the skip. */
	walkTo: { station: string; step?: number; round?: number }
	/** `lot station` calls run after the walk. */
	calls?: string[][]
	/** Run before the skip (a machine's forbidden words). */
	arrange?: () => void
	/** The skip's words after `skip`. */
	words: string[]
	/** The whole line, or a matcher of it. */
	output: (lot: StationLot) => unknown
}

/** The main checkout as git and the cli print it: canonical. */
function mainOf(lot: StationLot): string {
	return realpathSync.native(lot.cwd)
}

/** The signer refusal of `who`, a signer that is no person. */
function signerLine(params: { lot: StationLot; who: string }): string {
	return `lot station skip --by ${params.who}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout ${mainOf(params.lot)}`
}

/** A test-reviewer step 1 skip signed by `by` with `reason`. */
function testReviewerSkip(params: {
	by?: string
	reason?: string | null
	place?: string[]
}): string[] {
	return [
		'test-reviewer',
		...(params.place ?? ['--step', '1']),
		'--by',
		params.by ?? 'person-a',
		...(params.reason === null ? [] : ['--reason', params.reason ?? REASON]),
	]
}

/** A refusal whose line names something: exit 2, the line holding `text`. */
function holding(text: string): () => unknown {
	return function lineHolding() {
		return expect.stringContaining(text)
	}
}

const TEST_REVIEWER_NEXT = { station: 'test-reviewer', step: 1 }
/** Any refusal line of the verb (its wording is the build's). */
function ANY_REFUSAL(): unknown {
	return expect.stringMatching(/^lot station/)
}

const ROWS: Row[] = [
	...['orchestrator', 'lot-session', 'test-reviewer'].map((who) => ({
		name: `--by ${who} (no person) -> the signer line`,
		walkTo: TEST_REVIEWER_NEXT,
		words: testReviewerSkip({ by: who }),
		output: (lot: StationLot) => signerLine({ lot, who }),
	})),
	{
		name: 'reviewer round 1 while the walk asks test-reviewer step 1 (not the next) -> refused naming the next',
		walkTo: TEST_REVIEWER_NEXT,
		words: ['reviewer', '--round', '1', '--by', 'person-a', '--reason', REASON],
		output: holding('test-reviewer'),
	},
	{
		name: 'implementer step 1, the walk next (an edit station, never skippable) -> refused',
		walkTo: { station: 'implementer', step: 1 },
		words: ['implementer', '--step', '1', '--by', 'person-a', '--reason', REASON],
		output: ANY_REFUSAL,
	},
	{
		name: 'fixer round 1, the walk next (an edit station, never skippable) -> refused',
		walkTo: { station: 'fixer', round: 1 },
		words: ['fixer', '--round', '1', '--by', 'person-a', '--reason', REASON],
		output: ANY_REFUSAL,
	},
	{
		name: 'independent-reviewer, the walk next (never skippable) -> refused',
		walkTo: { station: 'independent-reviewer' },
		words: ['independent-reviewer', '--by', 'person-a', '--reason', REASON],
		output: ANY_REFUSAL,
	},
	{
		name: 'adjudicator of the first round, the walk next (never skippable) -> refused',
		walkTo: { station: 'adjudicator', round: 1 },
		words: ['adjudicator', '--round', '1', '--by', 'person-a', '--reason', REASON],
		output: ANY_REFUSAL,
	},
	{
		name: 'test-reviewer with no --step -> refused',
		walkTo: TEST_REVIEWER_NEXT,
		words: testReviewerSkip({ place: [] }),
		output: ANY_REFUSAL,
	},
	{
		name: "test-reviewer --step 2 (not the walk's step) -> refused",
		walkTo: TEST_REVIEWER_NEXT,
		words: testReviewerSkip({ place: ['--step', '2'] }),
		output: ANY_REFUSAL,
	},
	{
		name: "reviewer --round 2 while the walk asks reviewer round 1 (not the walk's round) -> refused",
		walkTo: { station: 'reviewer', round: 1 },
		words: ['reviewer', '--round', '2', '--by', 'person-a', '--reason', REASON],
		output: ANY_REFUSAL,
	},
	{
		name: 'no --reason -> refused',
		walkTo: TEST_REVIEWER_NEXT,
		words: testReviewerSkip({ reason: null }),
		output: ANY_REFUSAL,
	},
	{
		name: 'a --reason on two lines -> refused',
		walkTo: TEST_REVIEWER_NEXT,
		words: testReviewerSkip({ reason: 'one\ntwo' }),
		output: ANY_REFUSAL,
	},
	{
		name: 'a --reason of 201 characters -> refused',
		walkTo: TEST_REVIEWER_NEXT,
		words: testReviewerSkip({ reason: 'a'.repeat(201) }),
		output: ANY_REFUSAL,
	},
	{
		name: 'a --reason holding a forbidden word -> refused naming the reason',
		walkTo: TEST_REVIEWER_NEXT,
		arrange: function forbidFirstWord() {
			configureMachine({ userFileLines: [FIRST_WORD] })
		},
		words: testReviewerSkip({ reason: `for ${FIRST_WORD}` }),
		output: holding('--reason holds a forbidden word'),
	},
	{
		name: 'test-reviewer step 1 with its run open -> refused',
		walkTo: TEST_REVIEWER_NEXT,
		calls: [['start', 'test-reviewer', '--step', '1']],
		words: testReviewerSkip({}),
		output: ANY_REFUSAL,
	},
]

/** A working lot of effort medium, its walk recorded up to the row's station, then its calls run. */
function givenOf(row: Row): StationLot {
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'medium' })
	recordWalkUpTo({ lot, ...row.walkTo })
	for (const words of row.calls ?? []) judgingStation({ lot, words })
	row.arrange?.()
	return lot
}

/** `lot station <lot> skip <words>` run from `cwd`: its exit, its line, whether a skip file exists, the events written. */
function skipFrom(params: { lot: StationLot; cwd: string; words: string[] }) {
	const { lot } = params
	const events = eventsOf(lot).length
	const result = runLot({ cwd: params.cwd, argv: ['station', lot.name, 'skip', ...params.words] })
	return {
		exitCode: result.exitCode,
		output: result.output,
		skips: existsSync(join(lot.lotFolder, 'station-skips.jsonl')),
		written: eventsOf(lot).length - events,
	}
}

describe('lot station skip: refused, nothing written (R7)', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', (row) => {
		const lot = givenOf(row)

		expect(skipFrom({ lot, cwd: lot.cwd, words: row.words })).toEqual({
			exitCode: 2,
			output: row.output(lot),
			skips: false,
			written: 0,
		})
	})

	it('a person, from the lot worktree -> the place line naming the main checkout', () => {
		const lot = givenOf({
			name: 'place',
			walkTo: TEST_REVIEWER_NEXT,
			words: [],
			output: ANY_REFUSAL,
		})

		expect(skipFrom({ lot, cwd: workplaceOf({ lot }), words: testReviewerSkip({}) })).toEqual({
			exitCode: 2,
			output: `lot station skip --by is a person's signature: run it from the main checkout ${mainOf(lot)} of the lot's repository`,
			skips: false,
			written: 0,
		})
	})
})
