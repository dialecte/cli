/**
 * `primeOf` and `primeLines` (CB1 section 5.3, step 2 rows 1, 6, 6b, 7): the brief of a fresh session composed from
 * records already read, in its JSON and its text form; the partial and unreadable worktree lines, the running form of
 * `then` (D22) and a closed lot with nothing to hand over.
 */
import {
	sessionEvent,
	sessionStart,
	sessionTimeOf,
	stationEnd,
	stationStart,
} from '../../../test/lot-session-events.ts'
import {
	PRIME_BASE_COMMIT,
	PRIME_BASE_SHORT,
	PRIME_HASH_A,
	PRIME_HASH_B,
	PRIME_LOT,
	PRIME_PATHS,
} from '../../../test/prime-fixtures.constants.ts'
import { nextStationOf, primeParamsOf, primeSessionOf } from '../../../test/prime-fixtures.ts'
import { answerOf, questionOf, transitionOf } from '../../../test/store-records.ts'
import { primeLines, primeOf } from './prime.ts'

import { describe, expect, it } from 'vitest'

import type { ReviewLedgerRow } from '../review-rounds/review-rounds.types.ts'
import type { HandedOver } from './handed-over.types.ts'

function at(second: number): string {
	return sessionTimeOf({ second })
}

const LEDGER: ReviewLedgerRow[] = [
	{
		id: 'R1-1',
		round: 1,
		severity: 'blocking',
		at: 'src/a.ts:10',
		text: 'the guard is missing',
		state: 'open',
		openSeverity: 'blocking',
		fixedRound: undefined,
	},
	{
		id: 'R2-1',
		round: 2,
		severity: 'should fix',
		at: 'src/b.ts:3',
		text: 'a name is wrong',
		state: 'fix to verify',
		openSeverity: 'should fix',
		fixedRound: undefined,
	},
	{
		id: 'R2-2',
		round: 2,
		severity: 'nit',
		at: 'src/c.ts:1',
		text: 'a typo',
		state: 'fixed 3',
		openSeverity: undefined,
		fixedRound: 3,
	},
]

const WORKING_RECORDS = {
	events: [
		stationStart({ second: 1, run: 'run-0', station: 'test-writer', step: 1 }),
		stationEnd({ second: 2, run: 'run-0', station: 'test-writer', step: 1, exit: 0 }),
		sessionStart({ second: 3 }),
		stationStart({ second: 4, run: 'run-a', station: 'test-writer', step: 2 }),
		stationEnd({ second: 5, run: 'run-a', station: 'test-writer', step: 2, exit: 0 }),
		sessionEvent({
			second: 6,
			kind: 'step.start',
			run: 'run-red',
			step: 'tdd-red',
			throwaway: false,
		}),
		sessionEvent({
			second: 7,
			kind: 'step.end',
			run: 'run-red',
			step: 'tdd-red',
			throwaway: false,
			exit: 0,
		}),
		sessionEvent({
			second: 8,
			kind: 'scope.changed',
			by: 'cli',
			op: 'add',
			paths: ['src/b/', 'src/c/'],
		}),
		sessionEvent({ second: 9, kind: 'scope.changed', by: 'cli', op: 'drop', paths: ['src/a/'] }),
		sessionEvent({
			second: 10,
			kind: 'keep.changed',
			by: 'cli',
			op: 'keep',
			reason: 'wait for the verdict',
		}),
	],
	transitions: [
		transitionOf({ seq: 1, kind: 'start', at: at(0) }),
		transitionOf({ seq: 2, kind: 'question', at: at(11), question: questionOf(1) }),
		transitionOf({
			seq: 3,
			kind: 'question',
			at: at(13),
			question: { id: 'q2', audience: 'person', station: 'test-reviewer', text: 'Which API?' },
		}),
	],
	answers: [{ ...answerOf(1), answer: 'use the second', at: at(12) }],
}

const WORKING_PARAMS = primeParamsOf({
	status: {
		design: { required: false, reasons: [], state: 'approved', by: null, uncovered: [] },
		questions: [
			{ id: 'q2', audience: 'person', station: 'test-reviewer', text: 'Which API?', asked: at(13) },
		],
		scope: { brief: ['src/'], effective: ['src/', 'src/b/', 'src/c/'], changes: [] },
		next: `dialecte lot station ${PRIME_LOT} start test-reviewer --step 2`,
		also: [`dialecte lot wait ${PRIME_LOT}`, 'a second route'],
	},
	station: { station: 'test-reviewer', step: 2 },
	session: { stations: 1 },
	records: WORKING_RECORDS,
	findings: LEDGER,
	handedOver: {
		partial: false,
		current: PRIME_HASH_A,
		recorded: PRIME_HASH_A,
		last: { kind: 'station.end', at: at(5), station: 'test-writer' },
		uncommitted: 2,
	},
})

const WORKING_LINES = [
	`${PRIME_LOT}: working since ${at(20)} · effort medium · design approved`,
	`worktree ${PRIME_PATHS.worktree} · branch feat/session-fixture · base main ${PRIME_BASE_SHORT}`,
	'station test-reviewer step 2 of 3 · attempt 1',
	`next: dialecte lot station ${PRIME_LOT} start test-reviewer --step 2`,
	`also: dialecte lot wait ${PRIME_LOT} | a second route`,
	'questions: 1 open',
	'  q2 (person): Which API?',
	'findings: 2 open',
	'  R1-1 round 1 blocking src/a.ts:10: the guard is missing',
	'  R2-1 round 2 should fix src/b.ts:3: a name is wrong (fix to verify)',
	'scope: 3 entries',
	'  src/',
	'  src/b/',
	'  src/c/',
	`since ${at(3)}:`,
	`  ${at(5)} test-writer step 2 exit 0`,
	`  ${at(7)} tdd-red exit 0`,
	`  ${at(8)} scope add src/b/, src/c/`,
	`  ${at(9)} scope drop src/a/`,
	`  ${at(10)} keep keep: wait for the verdict`,
	`  ${at(11)} question q1 (caller): One question, one line.`,
	`  ${at(12)} answer q1: use the second`,
	`  ${at(13)} question q2 (person): Which API?`,
	'session: 0 steps, 0 review rounds (renew at 2 / 2) · tokens n/a',
	`read: brief ${PRIME_PATHS.brief} · plan ${PRIME_PATHS.plan}`,
	`then: dialecte lot session ${PRIME_LOT} start`,
]

describe('primeOf and primeLines, a working lot', () => {
	it('the records of a working lot -> the JSON, field by field', () => {
		expect(primeOf(WORKING_PARAMS)).toEqual({
			lot: PRIME_LOT,
			state: 'working',
			since: at(20),
			effort: 'medium',
			design: 'design approved',
			repository: PRIME_PATHS.repository,
			worktree: PRIME_PATHS.worktree,
			branch: 'feat/session-fixture',
			base: { ref: 'main', commit: PRIME_BASE_COMMIT },
			station: nextStationOf({ station: 'test-reviewer', step: 2 }),
			attempt: 1,
			next: `dialecte lot station ${PRIME_LOT} start test-reviewer --step 2`,
			also: [`dialecte lot wait ${PRIME_LOT}`, 'a second route'],
			questions: [{ id: 'q2', audience: 'person', text: 'Which API?' }],
			findings: [
				{
					id: 'R1-1',
					round: 1,
					severity: 'blocking',
					at: 'src/a.ts:10',
					text: 'the guard is missing',
					state: 'open',
				},
				{
					id: 'R2-1',
					round: 2,
					severity: 'should fix',
					at: 'src/b.ts:3',
					text: 'a name is wrong',
					state: 'fix to verify',
				},
			],
			scope: ['src/', 'src/b/', 'src/c/'],
			previous: {
				from: at(3),
				entries: [
					{ at: at(5), text: 'test-writer step 2 exit 0' },
					{ at: at(7), text: 'tdd-red exit 0' },
					{ at: at(8), text: 'scope add src/b/, src/c/' },
					{ at: at(9), text: 'scope drop src/a/' },
					{ at: at(10), text: 'keep keep: wait for the verdict' },
					{ at: at(11), text: 'question q1 (caller): One question, one line.' },
					{ at: at(12), text: 'answer q1: use the second' },
					{ at: at(13), text: 'question q2 (person): Which API?' },
				],
			},
			session: primeSessionOf({ stations: 1 }),
			handedOver: WORKING_PARAMS.handedOver,
			files: { brief: PRIME_PATHS.brief, plan: PRIME_PATHS.plan, design: null },
			thenLine: `dialecte lot session ${PRIME_LOT} start`,
		})
	})

	it('the same records -> the text form, line by line in the order of section 5.3.2', () => {
		expect(primeLines({ prime: primeOf(WORKING_PARAMS), status: WORKING_PARAMS.status })).toEqual(
			WORKING_LINES,
		)
	})
})

type WorktreeRow = {
	name: string
	handedOver: HandedOver | null
	status?: { worktree: null; simulated: true }
	/** The lines of the text that start `worktree`, `session` or `!`, in order. */
	expected: string[]
}

const PARTIAL: HandedOver = {
	partial: true,
	current: PRIME_HASH_B,
	recorded: PRIME_HASH_A,
	last: { kind: 'station.end', at: at(5), station: 'implementer' },
	uncommitted: 3,
}

const WORKTREE_LINE = `worktree ${PRIME_PATHS.worktree} · branch feat/session-fixture · base main ${PRIME_BASE_SHORT}`
const SESSION_LINE = 'session: 0 steps, 0 review rounds (renew at 2 / 2) · tokens n/a'

const WORKTREE_ROWS: WorktreeRow[] = [
	{
		name: 'a partial worktree -> the first ! line, naming the station, both hashes (12 characters) and the paths',
		handedOver: PARTIAL,
		expected: [
			WORKTREE_LINE,
			SESSION_LINE,
			`! previous attempt left a partial worktree: changed since implementer handed it over at ${at(5)} (handed over ${PRIME_HASH_A.slice(0, 12)}, now ${PRIME_HASH_B.slice(0, 12)}; 3 uncommitted path(s))`,
		],
	},
	{
		name: 'an unreadable worktree -> the second ! line, with why',
		handedOver: { unreadable: `${PRIME_PATHS.worktree}: not a git repository` },
		expected: [
			WORKTREE_LINE,
			SESSION_LINE,
			`! worktree ${PRIME_PATHS.worktree}: not a git repository: its state is not known`,
		],
	},
	{
		name: 'a partial worktree handed over by a check -> the word check names it',
		handedOver: { ...PARTIAL, last: { kind: 'check', at: at(7) } },
		expected: [
			WORKTREE_LINE,
			SESSION_LINE,
			`! previous attempt left a partial worktree: changed since check handed it over at ${at(7)} (handed over ${PRIME_HASH_A.slice(0, 12)}, now ${PRIME_HASH_B.slice(0, 12)}; 3 uncommitted path(s))`,
		],
	},
	{
		name: 'a partial worktree with no hash recorded -> the uncommitted count and no station handed it over',
		handedOver: {
			partial: true,
			current: PRIME_HASH_B,
			recorded: null,
			last: null,
			uncommitted: 2,
		},
		expected: [
			WORKTREE_LINE,
			SESSION_LINE,
			'! worktree: 2 uncommitted path(s) and no station handed it over',
		],
	},
	{
		name: 'a worktree read and whole -> no ! line',
		handedOver: {
			partial: false,
			current: PRIME_HASH_A,
			recorded: null,
			last: null,
			uncommitted: 0,
		},
		expected: [WORKTREE_LINE, SESSION_LINE],
	},
	{
		name: 'a simulated lot (no worktree, nothing read) -> worktree none, no ! line, the session line kept',
		handedOver: null,
		status: { worktree: null, simulated: true },
		expected: [
			`worktree none · branch feat/session-fixture · base main ${PRIME_BASE_SHORT}`,
			SESSION_LINE,
		],
	},
]

describe('primeLines, the worktree the previous attempt left', () => {
	for (const row of WORKTREE_ROWS)
		it(row.name, () => {
			const params = primeParamsOf({ handedOver: row.handedOver, status: row.status })

			expect(
				primeLines({ prime: primeOf(params), status: params.status }).filter((line) =>
					/^(worktree|session|!)/.test(line),
				),
			).toEqual(row.expected)
		})
})

const RUNNING_AT = at(20)
const RUNNING_STATION = nextStationOf({
	kind: 'running',
	station: 'reviewer',
	round: 1,
	why: `reviewer running since ${RUNNING_AT} (run run-9)`,
})
const RUNNING_SESSION = primeSessionOf({
	steps: 2,
	due: 'steps',
	running: { run: 'run-9', station: 'reviewer', at: RUNNING_AT },
})

describe('primeLines, a station running (D22)', () => {
	it('a running reviewer, due by steps, no renew recorded -> then is its end command with the verdict flag, the session line the running form', () => {
		const params = primeParamsOf({
			status: { station: RUNNING_STATION },
			session: RUNNING_SESSION,
			records: {
				events: [
					sessionStart({ second: 3 }),
					stationStart({ second: 20, run: 'run-9', station: 'reviewer', round: 1 }),
				],
			},
		})

		expect(
			primeLines({ prime: primeOf(params), status: params.status }).filter((line) =>
				/^(then|session)/.test(line),
			),
		).toEqual([
			'session: 2 steps, 0 review rounds: renew due (steps) · tokens n/a · renew after reviewer ends (run run-9)',
			`then: dialecte lot station ${PRIME_LOT} end reviewer --run run-9 --verdict <approve|fix-then-repass>`,
		])
	})

	it('nothing running -> then is the session start command', () => {
		const params = primeParamsOf({ session: { steps: 2, due: 'steps' } })

		expect(primeOf(params).thenLine).toBe(`dialecte lot session ${PRIME_LOT} start`)
	})
})

describe('primeOf, a closed lot', () => {
	it('a committed lot whose worktree is removed -> the state line and next, no session line, no ! line, no then line, then and handedOver null', () => {
		const params = primeParamsOf({
			status: {
				state: 'committed',
				checks: { worktree: 'removed', link: null, wouldRefuse: [] },
				next: `dialecte lot prune ${PRIME_LOT}`,
			},
			handedOver: null,
		})

		expect({
			thenLine: primeOf(params).thenLine,
			handedOver: primeOf(params).handedOver,
			lines: primeLines({ prime: primeOf(params), status: params.status }).filter((line) =>
				/^(\S+: committed|next:|session|!|then)/.test(line),
			),
		}).toEqual({
			thenLine: null,
			handedOver: null,
			lines: [
				`${PRIME_LOT}: committed since ${at(20)} · effort medium · design none`,
				`next: dialecte lot prune ${PRIME_LOT}`,
			],
		})
	})
})
