/**
 * `lot decide <id> fixed <n>` names a round that verified something: a snapshot round, or one of
 * the independent rounds above the last snapshot round `m` (at most `m` + the completed `independent-reviewer` runs
 * that ended after round `m`'s snapshot; a running one does not count here). The check that `n` comes after the row's
 * round stays first. A refusal is exit 2 with the ledger unchanged. The card's review line flags a hand-written
 * `fixed <n>` naming no such round as `fixed <n> (no such round)` (`fixed 9` with snapshots 1-3 and one independent
 * review). The verbs run from the lot's worktree (the identity names the scratch repository).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeLedger } from '../../test/lot-report-workspace.ts'
import { createStationLot } from '../../test/lot-station-workspace.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { buildReviewLine } from '../lib/gate-records/card-gates.ts'
import { runRecordVerb } from './record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { Move } from '../../test/station-records-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A working lot of effort high (cap 3), its story `moves`, its ledger rows `[round, severity, state]` (ids R<round>-<row>). */
function lotWith(params: { moves: Move[]; ledger: [number, string, string][] }): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'high' })
	writeLotBrief({ lot, stepCount: 1 })
	if (params.moves.length > 0) playMoves({ lot, moves: params.moves })
	writeLedger({ lot, findings: params.ledger })
	return lot
}

/** `lot decide <folder> <id> fixed <round>` from the lot's worktree. */
function decideFixed(params: { lot: StationLot; id: string; round: number }) {
	return runRecordVerb({
		verb: 'decide',
		cwd: params.lot.cwd,
		argv: [params.lot.lotFolder, params.id, 'fixed', String(params.round), '--by', 'person-a'],
	})
}

function ledgerText(lot: StationLot): string {
	return readFileSync(join(lot.lotFolder, 'findings-ledger.md'), 'utf8')
}

/** The state cell of each ledger row, in file order. */
function ledgerStates(lot: StationLot): string[] {
	return [...ledgerText(lot).matchAll(/^\| R\d+-\d+ \|.*\| ([^|]+) \|$/gm)].map((match) =>
		match[1].trim(),
	)
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * The refusal of `fixed <n>` naming no round: `afterRound` and `rounds` are pattern fragments (the design leaves the
 * round of a lot with no snapshot and the list's content open, see the report).
 */
function noSuchRound(params: {
	lot: StationLot
	round: number
	count: number
	afterRound: string
	rounds: string
}): RegExp {
	const { lot, round, count } = params
	return new RegExp(
		`^lot decide: fixed ${round}: round ${round} has no snapshot in ${escapeRegExp(lot.lotFolder)} and is not one of the ${count} independent rounds after round ${params.afterRound} \\(rounds: ${params.rounds}\\)$`,
	)
}

const SNAPSHOTS_1_3: Move[] = [{ snapshot: 1 }, { snapshot: 2 }, { snapshot: 3 }]
const INDEPENDENT_DONE: Move = { station: 'independent-reviewer', verdict: 'fix-then-repass' }

describe('lot decide fixed <n>: a round that exists', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('no snapshot: fixed 2 on a row of the first round -> exit 2, no such round (rounds: none), the ledger unchanged; a row raised in a later round, fixed 2, still gets the existing refusal first', () => {
		const lot = lotWith({
			moves: [],
			ledger: [
				[1, 'blocking', 'open'],
				[3, 'nit', 'open'],
			],
		})
		const before = ledgerText(lot)

		const noSnapshot = decideFixed({ lot, id: 'R1-1', round: 2 })
		const existingFirst = decideFixed({ lot, id: 'R3-2', round: 2 })

		expect({ noSnapshot, existingFirst }).toEqual({
			noSnapshot: {
				exitCode: 2,
				output: expect.stringMatching(
					noSuchRound({ lot, round: 2, count: 0, afterRound: '(0|none)', rounds: 'none' }),
				),
			},
			existingFirst: {
				exitCode: 2,
				output:
					'lot decide: R3-2 was raised in round 3: the round that verified its fix comes after it',
			},
		})
		expect(ledgerText(lot)).toBe(before)
	})

	it('snapshots 1-2: fixed 2 written (a snapshot round), fixed 3 refused (exit 2, rounds 1, 2), its row left open', () => {
		const lot = lotWith({
			moves: [{ snapshot: 1 }, { snapshot: 2 }],
			ledger: [
				[1, 'blocking', 'open'],
				[1, 'nit', 'open'],
			],
		})

		const snapshotRound = decideFixed({ lot, id: 'R1-1', round: 2 })
		const noRound = decideFixed({ lot, id: 'R1-2', round: 3 })

		expect({ snapshotRound: snapshotRound.exitCode, noRound }).toEqual({
			snapshotRound: 0,
			noRound: {
				exitCode: 2,
				output: expect.stringMatching(
					noSuchRound({ lot, round: 3, count: 0, afterRound: '2', rounds: '1, 2' }),
				),
			},
		})
		expect(ledgerStates(lot)).toEqual(['fixed 2', 'open'])
	})

	it('snapshots 1-3 and one completed independent review after the last snapshot: fixed 4 written (the independent round), fixed 5 refused (1 independent round)', () => {
		const lot = lotWith({
			moves: [...SNAPSHOTS_1_3, INDEPENDENT_DONE],
			ledger: [
				[1, 'blocking', 'open'],
				[1, 'nit', 'open'],
			],
		})

		const independent = decideFixed({ lot, id: 'R1-1', round: 4 })
		const beyond = decideFixed({ lot, id: 'R1-2', round: 5 })

		expect({ independent: independent.exitCode, beyond }).toEqual({
			independent: 0,
			beyond: {
				exitCode: 2,
				output: expect.stringMatching(
					noSuchRound({ lot, round: 5, count: 1, afterRound: '3', rounds: '1, 2, 3(, 4)?' }),
				),
			},
		})
		expect(ledgerStates(lot)).toEqual(['fixed 4', 'open'])
	})

	it('snapshots 1-3 and an independent review still running (not counted by decide) -> fixed 4 refused, 0 independent rounds', () => {
		const lot = lotWith({
			moves: [...SNAPSHOTS_1_3, { open: 'independent-reviewer' }],
			ledger: [[1, 'blocking', 'open']],
		})
		const before = ledgerText(lot)

		expect(decideFixed({ lot, id: 'R1-1', round: 4 })).toEqual({
			exitCode: 2,
			output: expect.stringMatching(
				noSuchRound({ lot, round: 4, count: 0, afterRound: '3', rounds: '1, 2, 3' }),
			),
		})
		expect(ledgerText(lot)).toBe(before)
	})

	const NOT_COUNTED: { title: string; moves: Move[] }[] = [
		{
			title: 'an independent review after round 3 ended with verdict failed',
			moves: [...SNAPSHOTS_1_3, { station: 'independent-reviewer', verdict: 'failed' }],
		},
		{
			title: 'an independent review after round 3 ended with verdict limit',
			moves: [...SNAPSHOTS_1_3, { station: 'independent-reviewer', verdict: 'limit' }],
		},
		{
			title: "an independent review that ended before round 3's snapshot",
			moves: [{ snapshot: 1 }, { snapshot: 2 }, INDEPENDENT_DONE, { snapshot: 3 }],
		},
	]

	for (const { title, moves } of NOT_COUNTED)
		it(`snapshots 1-3, ${title} (not counted) -> fixed 4 refused, 0 independent rounds, the ledger unchanged`, () => {
			const lot = lotWith({ moves, ledger: [[1, 'blocking', 'open']] })
			const before = ledgerText(lot)

			expect(decideFixed({ lot, id: 'R1-1', round: 4 })).toEqual({
				exitCode: 2,
				output: expect.stringMatching(
					noSuchRound({ lot, round: 4, count: 0, afterRound: '3', rounds: '1, 2, 3' }),
				),
			})
			expect(ledgerText(lot)).toBe(before)
		})

	it('snapshots 1-3 and one independent review, fixed 9 -> exit 2, past the independent count, the ledger unchanged', () => {
		const lot = lotWith({
			moves: [...SNAPSHOTS_1_3, INDEPENDENT_DONE],
			ledger: [[2, 'should fix', 'open']],
		})
		const before = ledgerText(lot)

		expect(decideFixed({ lot, id: 'R2-1', round: 9 })).toEqual({
			exitCode: 2,
			output: expect.stringMatching(
				noSuchRound({ lot, round: 9, count: 1, afterRound: '3', rounds: '1, 2, 3(, 4)?' }),
			),
		})
		expect(ledgerText(lot)).toBe(before)
	})
})

describe(
	"the card's review line flags a fix naming no round",
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a hand-written ledger closing a row by a round past the independent count (snapshots 1-3, one independent review) -> fixed 9 (no such round) on the line; the row fixed 4 is not flagged', () => {
			const lot = lotWith({
				moves: [...SNAPSHOTS_1_3, { station: 'independent-reviewer', verdict: 'approve' }],
				ledger: [
					[1, 'blocking', 'fixed 9'],
					[2, 'nit', 'fixed 4'],
				],
			})

			const { detail } = buildReviewLine({ folder: lot.lotFolder })

			expect({
				flagsNine: detail.includes('fixed 9 (no such round)'),
				flagsFour: detail.includes('fixed 4 (no such round)'),
			}).toEqual({ flagsNine: true, flagsFour: false })
		})

		it('snapshots 1-2 and one independent review (the third round), a hand-written fixed 4 -> fixed 4 (no such round) on the line', () => {
			const lot = lotWith({
				moves: [
					{ snapshot: 1 },
					{ snapshot: 2 },
					{ station: 'independent-reviewer', verdict: 'approve' },
				],
				ledger: [[1, 'blocking', 'fixed 4']],
			})

			expect(buildReviewLine({ folder: lot.lotFolder }).detail).toContain('fixed 4 (no such round)')
		})
	},
)
