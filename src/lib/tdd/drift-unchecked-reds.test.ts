/**
 * The reds of a lot taken with production not checked: `lot review` and the hand-over card list them by name in one
 * line, and a red carried or moved from another keeps what that one holds.
 */
import { appendFileSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { tddIn } from '../../../test/carry-tdd-workspace.ts'
import { noRepositoryCli } from '../../../test/repository-cli-probe.ts'
import { A4_LABEL } from '../../../test/retire-lot.constants.ts'
import { git } from '../../../test/scratch-repository.ts'
import { ADD, FAILING_TEST, TEST_FILE } from '../../../test/tdd-drift-lot.constants.ts'
import * as drift from '../../../test/tdd-drift-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { rebuiltFromOf, provenLotOf } from '../../../test/voided-lot.ts'
import { runLot } from '../../commands/lot.ts'
import { buildHandoverCard } from '../handover/handover-card.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { RETIRED_STORE_KIND } from './retired-reds.constants.ts'
import { appendRetiredLine } from './retired-reds.ts'
import { appendEntries } from './tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TddEntry } from './tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PREFIX = '! reds taken with production not checked: '
const TWO_LISTED =
	'! reds taken with production not checked: 2 case(s): {first} ({firstMark}); {second} ({secondMark})'
const ONE_LISTED = '! reds taken with production not checked: 1 case(s): {case} ({mark})'

const ONE_MARK =
	'the lot base changed since the end of run one (lot base at that end: aaaaaaaaaaaa, now: bbbbbbbbbbbb)'
const TWO_MARK =
	'the lot base cannot be read now (lot base at that end: cccccccccccc, now: not read)'

const NAME = 'one plus two → four'
const CASE = `${TEST_FILE}::${NAME}`
const PACKAGE = 'packages/a'
const EARLY = '2026-12-01T10:00:00.000Z'
const LATE = '2026-12-01T11:00:00.000Z'

/** A receipt as written: its package, kind and time, and the mark when it holds one. */
type Row = {
	package: string
	kind: 'red' | 'green'
	at: string
	project?: string
	flags?: 'rollback'[]
	driftUnchecked?: string
}

function listedOf(lines: string[]): string[] {
	return lines.filter((line) => line.startsWith(PREFIX))
}

function oneListed(params: { label: string; mark: string }): string {
	return ONE_LISTED.replace('{case}', params.label).replace('{mark}', params.mark)
}

const TOP_RED: Row = { package: '', kind: 'red', at: EARLY, driftUnchecked: TWO_MARK }
const BELOW_RED: Row = { package: PACKAGE, kind: 'red', at: EARLY, driftUnchecked: ONE_MARK }
const TOP_LINE = oneListed({ label: CASE, mark: TWO_MARK })
const BOTH_LINE = TWO_LISTED.replace('{first}', `${PACKAGE}/${CASE}`)
	.replace('{firstMark}', ONE_MARK)
	.replace('{second}', CASE)
	.replace('{secondMark}', TWO_MARK)

const ROWS: {
	title: string
	rows: Row[]
	voided: { package: string; through: string }[]
	listed: string[]
}[] = [
	{
		title: 'two cases of two packages → one line, each with its bases',
		rows: [BELOW_RED, TOP_RED],
		voided: [],
		listed: [BOTH_LINE],
	},
	{
		title: 'a case a project runs → named with it',
		rows: [{ ...TOP_RED, project: 'unit' }],
		voided: [],
		listed: [oneListed({ label: `${CASE} [unit]`, mark: TWO_MARK })],
	},
	{
		title: 'a later red that was checked → out',
		rows: [BELOW_RED, TOP_RED, { package: PACKAGE, kind: 'red', at: LATE }],
		voided: [],
		listed: [TOP_LINE],
	},
	{
		title: 'a later unchecked red → its mark',
		rows: [TOP_RED, { ...TOP_RED, at: LATE, driftUnchecked: ONE_MARK }],
		voided: [],
		listed: [oneListed({ label: CASE, mark: ONE_MARK })],
	},
	{
		title: 'a later rollback red and a later green → still listed',
		rows: [
			TOP_RED,
			{ package: '', kind: 'red', at: LATE, flags: ['rollback'] },
			{ package: '', kind: 'green', at: LATE },
		],
		voided: [],
		listed: [TOP_LINE],
	},
	{
		title: 'a voided red → out, its namesake of another package kept',
		rows: [BELOW_RED, TOP_RED],
		voided: [{ package: PACKAGE, through: EARLY }],
		listed: [TOP_LINE],
	},
	{
		title: 'no red holds a mark → no line',
		rows: [{ package: '', kind: 'red', at: EARLY }],
		voided: [],
		listed: [],
	},
]

/** The receipt of `row` appended to the ledger, from its package's folder. */
function writeRow(params: { root: string; row: Row }): void {
	const { package: folder, ...row } = params.row
	const cwd = join(params.root, folder)
	mkdirSync(cwd, { recursive: true })
	const hashes = { testFileHash: 'a', caseHash: 'b', productionHash: 'c' }
	const entry = { file: TEST_FILE, name: NAME, ...hashes, ...row }
	const refused = appendEntries({ root: cwd, entries: [entry as TddEntry] })
	if (refused !== undefined) throw new Error(`the ledger refused the row: ${refused.refused}`)
}

/** The card of the lot's worktree for its lot folder: its tdd lines, its verdict and failed gates. */
function cardOfLot(made: ReturnType<typeof drift.createDriftLot>) {
	const card = buildHandoverCard({
		root: made.root,
		folder: made.lot.lotFolder,
		branch: 'feat/x',
		head: git({ root: made.root, args: ['rev-parse', 'HEAD'] }).trim(),
		notes: undefined,
		lots: [],
		commits: [],
		probe: noRepositoryCli,
	})
	return {
		listed: listedOf((card.tdd ?? []).map((line) => line.text)),
		state: { verdict: card.verdict, failedGates: card.failedGates },
	}
}

/** Lots whose only red was taken after a rebase, each with the mark that red holds. */
const UNCHECKED_REDS = [
	{
		title: 'a rebase since the last end',
		arrange: async () => {
			const made = await drift.writerEndedLot()
			const before = drift.shortMainOf(made.root)
			const { run } = drift.lastEndOf(made.lot)
			drift.rebaseOnMovedBase({ root: made.root })
			const now = drift.shortMainOf(made.root)
			await drift.redIn({ root: made.root })
			const reason = `the lot base changed since the end of run ${run}`
			return { made, mark: `${reason} (lot base at that end: ${before}, now: ${now})` }
		},
	},
	{
		title: 'a rebase inside the only edit station',
		arrange: async () => {
			const made = drift.createDriftLot()
			await drift.runStation({
				...made,
				station: 'test-writer',
				change: () => {
					drift.rebaseOnMovedBase({ root: made.root })
					drift.put({ root: made.root, file: TEST_FILE, content: FAILING_TEST })
				},
			})
			const { run } = drift.lastEndOf(made.lot)
			const now = drift.shortMainOf(made.root)
			await drift.redIn({ root: made.root })
			const reason = `the lot base changed during run ${run}, or its start or its end recorded none`
			return { made, mark: `${reason} (lot base at that end: not recorded, now: ${now})` }
		},
	},
]

describe(
	'the reds taken with production not checked',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(ROWS)('$title', ({ rows, voided, listed }) => {
			const made = drift.createDriftLot()
			for (const row of rows) writeRow({ root: made.root, row })
			for (const line of voided)
				appendRetiredLine({
					lotFolder: made.lot.lotFolder,
					line: {
						kind: RETIRED_STORE_KIND,
						case: CASE,
						redAt: line.through,
						reason: 'r',
						by: 'a-person',
						at: LATE,
						...line,
					},
				})

			expect(listedOf(drift.reviewLinesOf(made))).toEqual(listed)
		})

		it.each(UNCHECKED_REDS)(
			'$title → the card and lot review list it; state and approve line unchanged',
			async ({ arrange }) => {
				const { made, mark } = await arrange()
				const card = cardOfLot(made)
				const review = drift.landedReviewOf(made)
				drift.rewriteReceipts({
					root: made.root,
					kind: 'red',
					fields: { driftUnchecked: undefined },
				})
				const unmarkedCard = cardOfLot(made)
				const unmarkedReview = drift.landedReviewOf(made)

				const line = oneListed({ label: CASE, mark })
				expect({
					card: card.listed,
					state: card.state,
					review: listedOf(review),
					rest: review.filter((one) => !one.startsWith(PREFIX)),
				}).toEqual({
					card: [line],
					state: unmarkedCard.state,
					review: [line],
					rest: unmarkedReview,
				})
			},
		)

		it('an edit station that changes a file ends, the red taken again → no mark, the line gone', async () => {
			const made = await drift.writerEndedLot()
			drift.rebaseOnMovedBase({ root: made.root })
			await drift.redIn({ root: made.root })
			const open = listedOf(drift.reviewLinesOf(made))

			await drift.runStation({
				...made,
				station: 'test-writer',
				change: () =>
					drift.put({ root: made.root, file: TEST_FILE, content: `${FAILING_TEST}// again\n` }),
			})
			await drift.redIn({ root: made.root })

			expect({
				open: open.length,
				marked: drift.receiptsOf(made.root).map((one) => typeof one.driftUnchecked),
				closed: listedOf(drift.reviewLinesOf(made)),
			}).toEqual({ open: 1, marked: ['string', 'undefined'], closed: [] })
		})
	},
)

/** A lot rebuilt from one whose red of A4 holds `fields`; the red its own `tdd red` carries. */
async function carriedRedOf(params: { fields: Record<string, unknown>; events: string }) {
	const stranded = await provenLotOf()
	drift.rewriteReceipts({ root: stranded.lot.worktree, kind: 'red', fields: params.fields })
	const rebuilt = await rebuiltFromOf({ stranded })
	appendFileSync(join(rebuilt.lot.lotFolder, STORE_FILES.events), params.events)
	const red = await tddIn({ cwd: rebuilt.lot.worktree, argv: ['red'] })
	const carried = drift
		.receiptsOf(rebuilt.lot.worktree)
		.filter((one) => one.kind === 'red' && one.carriedFrom !== undefined)
	return {
		unchecked: red.output.split('\n').some((line) => line.startsWith('! tdd red: not checked')),
		carried: carried.map(({ name, driftUnchecked }) => ({ name, driftUnchecked })),
	}
}

type Step = (root: string) => void

function nothing(): void {}

function rebase(root: string): void {
	drift.rebaseOnMovedBase({ root })
}

/**
 * A case red after `beforeSource`, made green, then moved to another file in a test-writer station; the red taken of
 * it after `beforeMoved`.
 */
async function movedRedOf(params: { beforeSource: Step; beforeMoved: Step }) {
	const made = await drift.writerEndedLot()
	const { root } = made
	params.beforeSource(root)
	await drift.redIn({ root })
	await drift.runStation({
		...made,
		station: 'implementer',
		change: () =>
			drift.put({ root, file: 'src/add.ts', content: ADD.replace('right\n', 'right + 1\n') }),
	})
	await tddIn({ cwd: root, argv: ['green'], now: new Date() })
	const to = 'src/moved.test.ts'
	await drift.runStation({
		...made,
		station: 'test-writer',
		change: () => {
			rmSync(join(root, TEST_FILE))
			drift.put({ root, file: to, content: FAILING_TEST })
			runLot({ cwd: root, argv: ['moved', TEST_FILE, to, 'a rename'] })
		},
	})
	params.beforeMoved(root)
	const red = await drift.redIn({ root })
	const reds = drift.receiptsOf(root).filter((one) => one.kind === 'red')
	const [source, moved] = reds
	return {
		unchecked: red.output.split('\n').some((line) => line.startsWith('! tdd red: not checked')),
		reds: reds.map((one) => one.file),
		source: source?.driftUnchecked,
		moved: moved?.driftUnchecked,
	}
}

const CARRIED_NAME = A4_LABEL.slice(A4_LABEL.indexOf('::') + 2)

describe('a red taken from an earlier red', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each([
		{
			title: 'carried from an unchecked red, in a checked run → its mark',
			fields: { driftUnchecked: ONE_MARK },
			events: '',
			unchecked: false,
			mark: ONE_MARK,
		},
		{
			title: 'carried from a checked red, in an unchecked run → no mark',
			fields: {},
			events: 'not json\n',
			unchecked: true,
			mark: undefined,
		},
	])('$title', async ({ fields, events, unchecked, mark }) => {
		const answer = await carriedRedOf({ fields, events })

		expect(answer).toEqual({
			unchecked,
			carried: [{ name: CARRIED_NAME, driftUnchecked: mark }],
		})
	})

	it('moved from an unchecked red, in a checked run → the mark of that red', async () => {
		const answer = await movedRedOf({ beforeSource: rebase, beforeMoved: nothing })

		expect(answer).toEqual({
			unchecked: false,
			reds: [TEST_FILE, 'src/moved.test.ts'],
			source: expect.stringContaining('the lot base changed since the end of run '),
			moved: answer.source,
		})
	})

	it('moved from a checked red, in an unchecked run → no mark', async () => {
		const answer = await movedRedOf({ beforeSource: nothing, beforeMoved: rebase })

		expect(answer).toEqual({
			unchecked: true,
			reds: [TEST_FILE, 'src/moved.test.ts'],
			source: undefined,
			moved: undefined,
		})
	})
})
