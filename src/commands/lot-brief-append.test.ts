/**
 * `dialecte lot brief` appends commit entries and keeps its guards (SCE-1 step 3, D1, D3, D5): the entry list never
 * gets shorter and new entries go at its end, each placed path printed after its `appended entry` line; an append
 * waits while a committed path sits in no entry, unless the same brief places it into the last existing entry; a move
 * needs the lot's committed set (a worktree, a base that is no HEAD), a message-only edit does not; the wiring check
 * still judges an edit made after a move.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	ADDED_PATH,
	COMMITTED_FRAGMENT,
	ENTRY_ONE_COMMITTED,
	ENTRY_ONE_LOT,
	FIXED_FIELD_TAIL,
	IN_FLIGHT_LOT,
	IN_FLIGHT_OPEN_LOT,
	LOT_SESSION,
	MOVE_REASON,
	PERSON,
	PERSON_FROM_MAIN,
	R1_MOVED,
	X_FILE_ENTRY,
} from '../../test/lot-brief-move.constants.ts'
import { movableLot, moveOutcomeOf, refusalNaming, rewrittenBy } from '../../test/lot-brief-move.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { WIRING_SITE } from '../../test/wiring-fixtures.constants.ts'
import { wiringPlanOf } from '../../test/wiring-fixtures.ts'
import { declaredCommitOf } from '../lib/gate/hook-declared-commit.ts'
import { replaceWhole } from '../lib/store/publish.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type {
	AcceptedMoveRow,
	CommittedSetRow,
	MoveLotFixture,
	RefusedMoveRow,
} from '../../test/lot-brief-move.types.ts'
import type { ChangeRequestLot } from '../../test/lot-describe.types.ts'
import type { BriefLot } from '../lib/store/brief.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const [X_ENTRY, Y_ENTRY, Z_ENTRY] = ENTRY_ONE_COMMITTED
const U_ENTRY: BriefLot = { paths: ['src/u.ts'], message: 'feat(u): u answers three' }
const V_ENTRY: BriefLot = { paths: ['src/v.ts'], message: 'feat(v): v answers four' }
const REVIEW_ENTRY: BriefLot = { paths: [ADDED_PATH], message: 'docs(review): the review answers' }
/** A review folder, added to the scope and appended whole: its line keeps the trailing `/` the brief writes. */
const REVIEW_FOLDER = 'docs/review/'

/** The committed fragment and `src/y.ts`, which entry 2 names. */
const WITH_Y_FILES: Record<string, string> = {
	...COMMITTED_FRAGMENT,
	'src/y.ts': 'export const y = 2\n',
}

/** Every entry committed: entry 1 owns `src/x.ts` and the fragment, entry 2 `src/y.ts`. */
const EVERY_ENTRY_LOT: MoveLotFixture = {
	...ENTRY_ONE_LOT,
	files: WITH_Y_FILES,
	stored: [X_ENTRY, Y_ENTRY],
}

/** Entries 1 and 2 committed, entry 3 naming uncommitted paths only. */
const TWO_OF_THREE_LOT: MoveLotFixture = {
	...ENTRY_ONE_LOT,
	files: WITH_Y_FILES,
	stored: ENTRY_ONE_COMMITTED,
}

/** The in-flight lot's fragment placed into the last existing entry and `src/u.ts` in an appended entry. */
const IN_FLIGHT_PLACED: BriefLot[] = [
	X_FILE_ENTRY,
	{ ...Y_ENTRY, paths: [...Y_ENTRY.paths, 'changes/x.md'] },
	U_ENTRY,
]

const IN_FLIGHT_PLACED_LINES = [
	'placed changes/x.md: entry 2',
	`appended entry 3: ${U_ENTRY.message}`,
	'placed src/u.ts: entry 3',
]

/** `[e1, e2, e3]` → `[e1, e3, new]`: entry 2 rewritten in place with entry 3's paths, a new entry 3. */
const REWRITTEN_IN_PLACE: BriefLot[] = [X_ENTRY, Z_ENTRY, V_ENTRY]

const ACCEPTED_APPEND_ROWS: AcceptedMoveRow[] = [
	{
		title: 'R15: every entry committed, the added review file in an appended entry',
		...EVERY_ENTRY_LOT,
		moved: [X_ENTRY, Y_ENTRY, REVIEW_ENTRY],
		...PERSON_FROM_MAIN,
		lines: [`appended entry 3: ${REVIEW_ENTRY.message}`, `placed ${ADDED_PATH}: entry 3`],
	},
	{
		title: 'R15: every entry committed, the added review folder in an appended entry',
		...EVERY_ENTRY_LOT,
		added: REVIEW_FOLDER,
		moved: [X_ENTRY, Y_ENTRY, { ...REVIEW_ENTRY, paths: [REVIEW_FOLDER] }],
		...PERSON_FROM_MAIN,
		lines: [`appended entry 3: ${REVIEW_ENTRY.message}`, `placed ${REVIEW_FOLDER}: entry 3`],
	},
	{
		title:
			'R18: in flight, signed by a person, the last entry naming no committed path: the fragment into it, an uncommitted path into an appended entry',
		...IN_FLIGHT_OPEN_LOT,
		moved: IN_FLIGHT_PLACED,
		...PERSON_FROM_MAIN,
		lines: IN_FLIGHT_PLACED_LINES,
	},
	{
		title:
			'R24: in flight, signed by a person: the append also places the fragment into the last existing entry',
		...IN_FLIGHT_LOT,
		moved: IN_FLIGHT_PLACED,
		...PERSON_FROM_MAIN,
		lines: IN_FLIGHT_PLACED_LINES,
	},
	{
		title:
			'R25: equal length, [e1, e2, e3] -> [e1, e3, new], no committed work in e2 or e3, none in no entry: rewritten in place',
		...ENTRY_ONE_LOT,
		moved: REWRITTEN_IN_PLACE,
		...PERSON_FROM_MAIN,
		lines: [
			'placed src/v.ts: entry 3',
			'moved src/w.ts: entry 3 → entry 2',
			'removed src/y.ts from entry 2 (unplaced: every commit is refused while it differs from the lot base)',
			'moved src/z.ts: entry 3 → entry 2',
		],
	},
]

const REFUSED_APPEND_ROWS: RefusedMoveRow[] = [
	{
		title:
			'R24: in flight, signed by a person: an uncommitted path appended, the fragment left in no entry -> refused by the in-flight guard naming it and the last entry',
		...IN_FLIGHT_LOT,
		moved: [X_FILE_ENTRY, Y_ENTRY, U_ENTRY],
		by: PERSON,
		place: 'main',
		words: ['changes/x.md', 'entry 2'],
	},
	{
		title:
			'R15: every entry committed, the added review file placed into the last existing entry -> refused by (2) naming entry 2',
		...EVERY_ENTRY_LOT,
		moved: [X_ENTRY, { ...Y_ENTRY, paths: [...Y_ENTRY.paths, ADDED_PATH] }],
		by: PERSON,
		place: 'main',
		words: ['entry 2'],
	},
	{
		title:
			'R25: equal length, [e1, e2, e3] -> [e1, e3, new], e2 owning committed work -> refused by (1) naming its committed path',
		...TWO_OF_THREE_LOT,
		moved: REWRITTEN_IN_PLACE,
		by: PERSON,
		place: 'main',
		words: ['src/y.ts', 'committed'],
	},
	{
		title:
			'R21: an append that swaps the two committed entries -> refused by (1) naming a committed path',
		...EVERY_ENTRY_LOT,
		moved: [Y_ENTRY, X_ENTRY, V_ENTRY],
		by: PERSON,
		place: 'main',
		words: ['changes/x.md', 'committed'],
	},
	{
		title: 'R22: an appended entry with no path -> refused by the entry shape check naming lots[3]',
		...ENTRY_ONE_LOT,
		moved: [...ENTRY_ONE_COMMITTED, { ...V_ENTRY, paths: [] }],
		by: PERSON,
		place: 'main',
		words: ['lots[3]'],
	},
	{
		title: 'R23: an appended message over 100 characters -> refused by the headline check',
		...ENTRY_ONE_LOT,
		moved: [...ENTRY_ONE_COMMITTED, { ...V_ENTRY, message: `feat(v): ${'v'.repeat(100)}` }],
		by: PERSON,
		place: 'main',
		words: ['lots[3].message'],
	},
]

const COMMITTED_SET_ROWS: CommittedSetRow[] = [
	{
		title: 'R13: a lot whose worktree was removed',
		damage: removedWorktreeOf,
		words: (lot) => ['missing', lot.worktree],
	},
	{
		title: 'R16: a lot whose base is head-kind (no base branch, none configured)',
		damage: headKindBaseOf,
		words: () => ['base', 'HEAD'],
	},
]

/** The lot's worktree removed from its repository (`git worktree remove --force`): its committed set does not read. */
function removedWorktreeOf(lot: ChangeRequestLot): void {
	git({ root: lot.workspace.repository, args: ['worktree', 'remove', '--force', lot.worktree] })
}

/** No base branch left to read: origin removed and `main` renamed, so the lot base resolves to HEAD. */
function headKindBaseOf(lot: ChangeRequestLot): void {
	git({ root: lot.workspace.repository, args: ['remote', 'remove', 'origin'] })
	git({ root: lot.workspace.repository, args: ['branch', '-m', 'main', 'trunk'] })
}

/** The stored entries with entry 1's commit message reworded: no path moves, nothing appended. */
const MESSAGE_ONLY: BriefLot[] = [{ ...X_ENTRY, message: 'feat(x): x reworded' }, Y_ENTRY, Z_ENTRY]

/** A behaviour of step 1 that binds the wiring site, and one that binds nothing. */
const BINDING_BEHAVIOUR = `a data set asked -> \`${WIRING_SITE}\` adds one ExtRef`
const UNBOUND_BEHAVIOUR = 'a data set asked -> left as it is'

/**
 * `lot brief <lot> --from <the stored brief, step 1's behaviours and the entries replaced> --by <person>` from the main
 * checkout; its exit code and output.
 */
function stepEditOutcomeOf(params: {
	lot: ChangeRequestLot
	behaviours: string[]
	lots: BriefLot[]
}): { exitCode: number; output: string } {
	const briefPath = join(params.lot.lotFolder, 'brief.json')
	const stored = JSON.parse(readFileSync(briefPath, 'utf8')) as {
		steps: Record<string, unknown>[]
	}
	const from = join(temporaryFolder('dialecte-step-edit-'), 'brief.json')
	const steps = stored.steps.map((step, index) =>
		index === 0 ? { ...step, behaviours: params.behaviours } : step,
	)
	writeFileSync(from, `${JSON.stringify({ ...stored, steps, lots: params.lots }, null, 2)}\n`)
	const result = runLot({
		cwd: params.lot.workspace.repository,
		argv: ['brief', LOT_NAME, '--from', from, '--by', PERSON, '--reason', MOVE_REASON],
	})
	return { exitCode: result.exitCode, output: result.output }
}

/** The paths of the entries before `to` (0-based): what a commit through entry `to - 1` has done. */
function pathsBefore(params: { lots: BriefLot[]; to: number }): string[] {
	return params.lots.slice(0, params.to).flatMap((entry) => entry.paths)
}

describe('dialecte lot brief - appended entries', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ACCEPTED_APPEND_ROWS)(
		'$title -> written, the appended and moved lines printed',
		function acceptedRow(row) {
			const lot = movableLot(row)

			expect(moveOutcomeOf({ lot, lots: row.moved, by: row.by, place: row.place })).toEqual({
				exitCode: 0,
				lines: [...row.lines, expect.stringMatching(rewrittenBy({ by: row.by }))],
				lots: row.moved,
			})
		},
	)

	it.each(REFUSED_APPEND_ROWS)('$title, nothing written', function refusedRow(row) {
		const lot = movableLot(row)

		expect(moveOutcomeOf({ lot, lots: row.moved, by: row.by, place: row.place })).toEqual({
			exitCode: 1,
			lines: [expect.stringMatching(refusalNaming({ words: row.words }))],
			lots: row.stored,
		})
	})

	it('R20: a brief one entry shorter than the stored one -> refused by the length rule; one entry longer -> written, the appended line printed', () => {
		const lot = movableLot(ENTRY_ONE_LOT)
		const appended = [...ENTRY_ONE_COMMITTED, V_ENTRY]

		expect({
			shorter: moveOutcomeOf({ lot, lots: [X_ENTRY, Y_ENTRY], ...PERSON_FROM_MAIN }),
			longer: moveOutcomeOf({ lot, lots: appended, ...PERSON_FROM_MAIN }),
		}).toEqual({
			shorter: {
				exitCode: 1,
				lines: [`lot brief: lots ${FIXED_FIELD_TAIL}`],
				lots: ENTRY_ONE_COMMITTED,
			},
			longer: {
				exitCode: 0,
				lines: [
					`appended entry 4: ${V_ENTRY.message}`,
					'placed src/v.ts: entry 4',
					expect.stringMatching(rewrittenBy({ by: PERSON })),
				],
				lots: appended,
			},
		})
	})

	it.each(COMMITTED_SET_ROWS)(
		'$title -> the R1 placement refused naming it, a message-only edit written',
		function committedSetRow(row) {
			const lot = movableLot(ENTRY_ONE_LOT)
			row.damage(lot)

			expect({
				move: moveOutcomeOf({ lot, lots: R1_MOVED, ...PERSON_FROM_MAIN }),
				message: moveOutcomeOf({ lot, lots: MESSAGE_ONLY, ...PERSON_FROM_MAIN }),
			}).toEqual({
				move: {
					exitCode: 1,
					lines: [expect.stringMatching(refusalNaming({ words: row.words(lot) }))],
					lots: ENTRY_ONE_COMMITTED,
				},
				message: {
					exitCode: 0,
					lines: [expect.stringMatching(rewrittenBy({ by: PERSON }))],
					lots: MESSAGE_ONLY,
				},
			})
		},
	)

	it('R9: after the R1 placement, a message-only edit signed by lot-session from its worktree -> written', () => {
		const lot = movableLot(ENTRY_ONE_LOT)
		const reworded = R1_MOVED.map((entry, index) =>
			index === 0 ? { ...entry, message: 'feat(x): x reworded' } : entry,
		)

		expect({
			move: moveOutcomeOf({ lot, lots: R1_MOVED, ...PERSON_FROM_MAIN }).exitCode,
			message: moveOutcomeOf({ lot, lots: reworded, by: LOT_SESSION, place: 'own-worktree' }),
		}).toEqual({
			move: 0,
			message: {
				exitCode: 0,
				lines: [expect.stringMatching(rewrittenBy({ by: LOT_SESSION }))],
				lots: reworded,
			},
		})
	})

	it('R9b: after the R1 placement, an edit leaving the bound wiring site unbound -> refused naming the site', () => {
		const lot = movableLot(ENTRY_ONE_LOT)
		replaceWhole({ path: join(lot.lotFolder, 'plan.md'), text: wiringPlanOf() })

		expect({
			bound: stepEditOutcomeOf({ lot, behaviours: [BINDING_BEHAVIOUR], lots: R1_MOVED }).exitCode,
			unbound: stepEditOutcomeOf({ lot, behaviours: [UNBOUND_BEHAVIOUR], lots: R1_MOVED }),
		}).toEqual({
			bound: 0,
			unbound: {
				exitCode: 1,
				output: expect.stringMatching(
					new RegExp(`^lot brief: .*\\b${WIRING_SITE}\\b.*: nothing written$`, 'm'),
				),
			},
		})
	})

	it('R15 and R19: two entries appended after every committed one -> the review entry commits alone as declared 3 of 4, then the last as whole', () => {
		const lot = movableLot(EVERY_ENTRY_LOT)
		const moved = [X_ENTRY, Y_ENTRY, REVIEW_ENTRY, V_ENTRY]
		const work = pathsBefore({ lots: moved, to: moved.length })

		expect(
			[moveOutcomeOf({ lot, lots: moved, ...PERSON_FROM_MAIN })].map(function verdictsOf(outcome) {
				return {
					exitCode: outcome.exitCode,
					review: declaredCommitOf({
						lots: outcome.lots,
						work,
						done: pathsBefore({ lots: moved, to: 3 }),
						left: V_ENTRY.paths,
						baseKind: 'fork',
					}),
					last: declaredCommitOf({
						lots: outcome.lots,
						work,
						done: work,
						left: [],
						baseKind: 'fork',
					}),
				}
			})[0],
		).toEqual({
			exitCode: 0,
			review: { kind: 'declared', index: 2, of: 4, message: REVIEW_ENTRY.message },
			last: { kind: 'whole' },
		})
	})
})
