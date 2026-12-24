/**
 * `lot status` of a CI-first lot that landed (design 2.3), end to end over a lot folder and a real worktree: its next
 * line follows the worktree, the CI record and the approvals; the lot report, the inbox and the files-only status read
 * the same rows (no dirty row where nothing reads the worktree, its HEAD read from the git files).
 */
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { inboxIn } from '../../test/inbox-workspace.ts'
import { commitAfterLanding, readyLot, statusNextOf } from '../../test/landed-status-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLotReport } from '../lib/events/read-lot-report.ts'
import { LANDING_FILE } from '../lib/handover/land-lot.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { CI_RECORD_FILE } from '../lib/landing/ci-record.constants.ts'
import { REOPEN_FIX_NEXT } from '../lib/store/reopen-lot.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { lotStatusOf } from './lot-status.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReadyLot } from '../../test/landed-status-lot.types.ts'
import type { CiRecord } from '../lib/landing/ci-record.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LAND = `dialecte lot land ${LOT_NAME}`
const REVIEW = `dialecte lot review ${LOT_NAME} --no-open`
const APPROVE = `dialecte lot approve ${LOT_NAME} --by <who>`
const FIX_SHARD_2 = fillMessage({
	template: REOPEN_FIX_NEXT,
	values: { failing: 'shard 2', name: LOT_NAME },
})

/** The read of change request #7 at `head`, in `state`, as `lot review` kept it. */
function recordCi(params: {
	lot: ReadyLot
	head?: string
	state: CiRecord['state']
	failing?: string
	/** The checks the read held, instead of the ones its state implies. */
	checks?: CiRecord['checks']
}): void {
	const record: CiRecord = {
		schema: 1,
		at: '2026-11-27T10:00:00.000Z',
		by: 'review',
		number: 7,
		head: params.head ?? params.lot.head,
		state: params.state,
		checks:
			params.checks ??
			(params.failing === undefined
				? [{ name: 'ci-ok', outcome: params.state === 'green' ? 'passed' : 'pending', run: '111' }]
				: [{ name: params.failing, outcome: 'failing', run: '111' }]),
	}
	appendFileSync(join(params.lot.lotFolder, CI_RECORD_FILE), `${JSON.stringify(record)}\n`)
}

function approve(params: { lot: ReadyLot; head?: string }): void {
	appendFileSync(
		join(params.lot.lotFolder, STORE_FILES.approvals),
		`${JSON.stringify({ schema: 1, at: '', by: 'person-a', number: 7, head: params.head ?? params.lot.head })}\n`,
	)
}

/** A tracked change not committed. */
function dirtyTree(lot: ReadyLot): void {
	writeFileSync(join(lot.worktree, 'src', 'x.ts'), 'export const x = 3\n')
}

describe('lot status of a CI-first lot that landed', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; prepare: (lot: ReadyLot) => void; next: string }>([
		{
			name: 'no CI record of the landed head → review it, recording the checks',
			prepare: () => undefined,
			next: REVIEW,
		},
		{
			name: 'a pending record → review it again',
			prepare: (lot) => recordCi({ lot, state: 'pending' }),
			next: REVIEW,
		},
		{
			name: 'a failing record → the failing check named, fix, commit through the hook, land (never gate --full)',
			prepare: (lot) => recordCi({ lot, state: 'failing', failing: 'shard 2' }),
			next: FIX_SHARD_2,
		},
		{
			name: 'a green record, no approval → a person approves',
			prepare: (lot) => recordCi({ lot, state: 'green' }),
			next: APPROVE,
		},
		{
			name: 'W-21 a green record holding a lint check alone (no ci-ok) → review it again, never approve',
			prepare: (lot) =>
				recordCi({
					lot,
					state: 'green',
					checks: [{ name: 'lint', outcome: 'passed', run: '111' }],
				}),
			next: REVIEW,
		},
		{
			name: 'W-21 a green record holding lint and ci-ok → a person approves',
			prepare: (lot) =>
				recordCi({
					lot,
					state: 'green',
					checks: [
						{ name: 'lint', outcome: 'passed', run: '111' },
						{ name: 'ci-ok', outcome: 'passed', run: '111' },
					],
				}),
			next: APPROVE,
		},
		{
			name: 'a green record and the approval of the head → land',
			prepare: (lot) => {
				recordCi({ lot, state: 'green' })
				approve({ lot })
			},
			next: LAND,
		},
		{
			name: 'tracked changes in the worktree after a green record → commit through the hook, then land',
			prepare: (lot) => {
				recordCi({ lot, state: 'green' })
				dirtyTree(lot)
			},
			next: `commit through the hook, then ${LAND}`,
		},
		{
			name: 'a new commit after a green record of the landed head → land it (the record is not the new head’s)',
			prepare: (lot) => {
				recordCi({ lot, state: 'green' })
				commitAfterLanding(lot)
			},
			next: LAND,
		},
	])('$name', ({ prepare, next }) => {
		const lot = readyLot()
		prepare(lot)

		expect(statusNextOf(lot)).toBe(next)
	})

	it('a new commit after a green record, landed again → the new head has no record: review it again', () => {
		const lot = readyLot()
		recordCi({ lot, state: 'green' })
		approve({ lot })
		const pushed = commitAfterLanding(lot)
		writeFileSync(
			join(lot.lotFolder, LANDING_FILE),
			JSON.stringify({
				schema: 1,
				number: 7,
				url: 'https://host.test/pull/7',
				branch: 'feat/x',
				head: pushed,
				replaced: [],
				at: '2026-11-27T11:00:00Z',
			}),
		)

		expect(statusNextOf(lot)).toBe(REVIEW)
	})

	it('a worktree that is gone → today’s line: land again', () => {
		const lot = readyLot()
		recordCi({ lot, state: 'green' })
		git({
			root: lot.workspace.repository,
			args: ['worktree', 'remove', '--force', lot.worktree],
		})

		expect(statusNextOf(lot)).toBe(LAND)
	})
})

describe(
	'the other readers of a landed lot agree with lot status',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		const SAME_ROWS: { name: string; prepare: (lot: ReadyLot) => void; next: string }[] = [
			{ name: 'no record', prepare: () => undefined, next: REVIEW },
			{
				name: 'a failing record',
				prepare: (lot) => recordCi({ lot, state: 'failing', failing: 'shard 2' }),
				next: FIX_SHARD_2,
			},
			{
				name: 'a green record',
				prepare: (lot) => recordCi({ lot, state: 'green' }),
				next: APPROVE,
			},
			{
				name: 'a green record and a commit after it (HEAD read from the git files)',
				prepare: (lot) => {
					recordCi({ lot, state: 'green' })
					commitAfterLanding(lot)
				},
				next: LAND,
			},
		]

		it.each(SAME_ROWS)(
			'$name → lot status, the files-only status, the lot report and the inbox name the same line',
			({ prepare, next }) => {
				const lot = readyLot()
				prepare(lot)

				const report = readLotReport({ lotFolder: lot.lotFolder, now: new Date() })

				expect(statusNextOf(lot)).toBe(next)
				expect(lotStatusOf({ lotFolder: lot.lotFolder })?.next).toBe(next)
				expect(report?.next).toBe(next)
				expect(inboxIn({ cwd: lot.workspace.repository }).output).toContain(next)
			},
		)

		it('tracked changes → lot status asks to commit; where nothing reads the worktree (the report) there is no dirty row', () => {
			const lot = readyLot()
			recordCi({ lot, state: 'green' })
			dirtyTree(lot)

			const report = readLotReport({ lotFolder: lot.lotFolder, now: new Date() })

			expect(statusNextOf(lot)).toBe(`commit through the hook, then ${LAND}`)
			expect(report?.next).toBe(APPROVE)
			expect(lotStatusOf({ lotFolder: lot.lotFolder })?.next).toBe(APPROVE)
		})
	},
)

describe(
	'a damaged ci.jsonl line of a landed lot is skipped, never thrown on',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		/** The damaged line of the landed head's read: `checks` is what makes it damaged. */
		function damage(params: { lot: ReadyLot; state: CiRecord['state']; checks: unknown }): void {
			appendFileSync(
				join(params.lot.lotFolder, CI_RECORD_FILE),
				`${JSON.stringify({
					schema: 1,
					at: '2026-11-27T12:00:00.000Z',
					by: 'review',
					number: 7,
					head: params.lot.head,
					state: params.state,
					checks: params.checks,
				})}\n`,
			)
		}

		const DAMAGED: { name: string; prepare: (lot: ReadyLot) => void; next: string }[] = [
			{
				name: 'a null check item, no other line',
				prepare: (lot) => damage({ lot, state: 'green', checks: [null] }),
				next: REVIEW,
			},
			{
				name: 'a check with no name, after a green line',
				prepare: (lot) => {
					recordCi({ lot, state: 'green' })
					damage({ lot, state: 'failing', checks: [{ outcome: 'failing' }] })
				},
				next: APPROVE,
			},
			{
				name: 'a check of another outcome, after a green line',
				prepare: (lot) => {
					recordCi({ lot, state: 'green' })
					damage({ lot, state: 'failing', checks: [{ name: 'x', outcome: 'skipped' }] })
				},
				next: APPROVE,
			},
			{
				name: 'a failing line with a null check, after a green line',
				prepare: (lot) => {
					recordCi({ lot, state: 'green' })
					damage({ lot, state: 'failing', checks: [null] })
				},
				next: APPROVE,
			},
			{
				name: 'a failing line with a string check, after a green line',
				prepare: (lot) => {
					recordCi({ lot, state: 'green' })
					damage({ lot, state: 'failing', checks: ['ci-ok'] })
				},
				next: APPROVE,
			},
			{
				name: 'a failing line naming no failing check, after a green line',
				prepare: (lot) => {
					recordCi({ lot, state: 'green' })
					damage({ lot, state: 'failing', checks: [{ name: 'ci-ok', outcome: 'passed' }] })
				},
				next: APPROVE,
			},
		]

		/** The answers of the four readers, or what they threw. */
		function answersOf(params: { lot: ReadyLot; next: string }): unknown {
			const { lot, next } = params
			try {
				return {
					status: statusNextOf(lot),
					files: lotStatusOf({ lotFolder: lot.lotFolder })?.next,
					report: readLotReport({ lotFolder: lot.lotFolder, now: new Date() })?.next,
					inbox: inboxIn({ cwd: lot.workspace.repository }).output.includes(next),
				}
			} catch (error) {
				return String(error)
			}
		}

		it.each(DAMAGED)('$name -> every reader answers as if the line were absent', (row) => {
			const lot = readyLot()
			row.prepare(lot)

			expect(answersOf({ lot, next: row.next })).toEqual({
				status: row.next,
				files: row.next,
				report: row.next,
				inbox: true,
			})
		})
	},
)
