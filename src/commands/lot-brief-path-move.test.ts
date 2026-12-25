/**
 * `dialecte lot brief` moves a lot's paths between its commit entries (SCE-1 step 2, D2-D5): a person or the
 * orchestrator signs from the main checkout, every placed path lies in the lot's effective scope, no committed path
 * changes entry (a committed path in no entry goes to the last existing entry only), and no entry owning committed work
 * takes or gives an uncommitted path; each moved path is printed, the brief written.
 */
import {
	ACCEPTED_MOVE_ROWS,
	ENTRY_ONE_COMMITTED,
	ENTRY_ONE_LOT,
	FOUR_ENTRIES,
	LOT_SESSION,
	MOVE_REASON,
	PATH_ONLY_MOVED,
	PERSON,
	R1_MOVED,
	REFUSED_MOVE_ROWS,
} from '../../test/lot-brief-move.constants.ts'
import {
	movableLot,
	moveOutcomeOf,
	refusalNaming,
	rewrittenBy,
	unbornHeadOf,
	unreadScopeOf,
	unreadWorktreeOf,
} from '../../test/lot-brief-move.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { declaredCommitOf } from '../lib/gate/hook-declared-commit.ts'
import { readTransitions } from '../lib/store/transitions.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { MovePlace } from '../../test/lot-brief-move.types.ts'
import type { ChangeRequestLot } from '../../test/lot-describe.types.ts'
import type { BriefLot } from '../lib/store/brief.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type DamageRow = {
	title: string
	damage: (lot: ChangeRequestLot) => void
	by: string
	place: MovePlace
	words: string[]
}

const DAMAGE_ROWS: DamageRow[] = [
	{
		title:
			'R2: the R1 placement signed by lot-session from its worktree, whose HEAD names no commit -> the signer refusal, before any git read',
		damage: unbornHeadOf,
		by: LOT_SESSION,
		place: 'own-worktree',
		words: [LOT_SESSION],
	},
	{
		title:
			"R17: the R1 placement signed by a person from another lot's worktree, the lot's worktree not reading as git -> the main-checkout refusal, before any git read",
		damage: unreadWorktreeOf,
		by: 'person-x',
		place: 'other-worktree',
		words: ['main checkout'],
	},
	{
		title:
			'R12: the R1 placement on a lot whose scope changes do not read -> refused naming the damage',
		damage: unreadScopeOf,
		by: PERSON,
		place: 'main',
		words: ['scope-changes.jsonl'],
	},
]

/** The paths of the entries before `to` (0-based): what a partial commit through entry `to - 1` holds. */
function pathsBefore(params: { lots: BriefLot[]; to: number }): string[] {
	return params.lots.slice(0, params.to).flatMap((entry) => entry.paths)
}

/** The paths of the entries from `from` on (0-based): what a partial commit through entry `from - 1` leaves. */
function pathsFrom(params: { lots: BriefLot[]; from: number }): string[] {
	return params.lots.slice(params.from).flatMap((entry) => entry.paths)
}

describe('dialecte lot brief - path moves', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ACCEPTED_MOVE_ROWS)(
		'$title -> written, the moved lines printed',
		function acceptedRow(row) {
			const lot = movableLot(row)

			expect(moveOutcomeOf({ lot, lots: row.moved, by: row.by })).toEqual({
				exitCode: 0,
				lines: [...row.lines, expect.stringMatching(rewrittenBy({ by: row.by }))],
				lots: row.moved,
			})
		},
	)

	it.each(REFUSED_MOVE_ROWS)('$title, nothing written', function refusedRow(row) {
		const lot = movableLot(row)

		expect(moveOutcomeOf({ lot, lots: row.moved, by: row.by, place: row.place })).toEqual({
			exitCode: 1,
			lines: [expect.stringMatching(refusalNaming({ words: row.words }))],
			lots: row.stored,
		})
	})

	it.each(DAMAGE_ROWS)('$title, nothing written', function damageRow(row) {
		const lot = movableLot(ENTRY_ONE_LOT)
		row.damage(lot)

		expect(moveOutcomeOf({ lot, lots: R1_MOVED, by: row.by, place: row.place })).toEqual({
			exitCode: 1,
			lines: [expect.stringMatching(refusalNaming({ words: row.words }))],
			lots: ENTRY_ONE_COMMITTED,
		})
	})

	it('R10: a path-only change -> a brief transition signed and reasoned, not "already holds"', () => {
		const lot = movableLot(ENTRY_ONE_LOT)
		const transitions = readTransitions({ lotFolder: lot.lotFolder }).length

		expect(
			[moveOutcomeOf({ lot, lots: PATH_ONLY_MOVED })].map(function recordsOf(outcome) {
				return {
					exitCode: outcome.exitCode,
					transitions: readTransitions({ lotFolder: lot.lotFolder }).length,
					cause: readTransitions({ lotFolder: lot.lotFolder }).at(-1)?.cause,
				}
			})[0],
		).toEqual({
			exitCode: 0,
			transitions: transitions + 1,
			cause: { kind: 'brief', by: PERSON, reason: MOVE_REASON },
		})
	})

	it('R7: after a new path is placed into entry 3, partial commits of entry 2 then entry 3 each carry their own title', () => {
		const lot = movableLot({ ...ENTRY_ONE_LOT, stored: FOUR_ENTRIES })
		const moved = FOUR_ENTRIES.map((entry, index) =>
			index === 2 ? { ...entry, paths: [...entry.paths, 'src/v.ts'] } : entry,
		)
		const work = pathsBefore({ lots: moved, to: moved.length })

		expect(
			[moveOutcomeOf({ lot, lots: moved })].map(function verdictsOf(outcome) {
				return {
					exitCode: outcome.exitCode,
					entryTwo: declaredCommitOf({
						lots: outcome.lots,
						work,
						done: pathsBefore({ lots: moved, to: 2 }),
						left: pathsFrom({ lots: moved, from: 2 }),
						baseKind: 'fork',
					}),
					entryThree: declaredCommitOf({
						lots: outcome.lots,
						work,
						done: pathsBefore({ lots: moved, to: 3 }),
						left: pathsFrom({ lots: moved, from: 3 }),
						baseKind: 'fork',
					}),
				}
			})[0],
		).toEqual({
			exitCode: 0,
			entryTwo: { kind: 'declared', index: 1, of: 4, message: FOUR_ENTRIES[1].message },
			entryThree: { kind: 'declared', index: 2, of: 4, message: FOUR_ENTRIES[2].message },
		})
	})
})
