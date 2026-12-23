/**
 * What comes after `lot land` for a lot that lands through its change request (design 2.3): rows 1-6 of the landed
 * view, first match wins; no view, or no worktree in it, keeps today's line; `also` keeps `lot close`.
 */
import { entryOf, identityOf } from '../../../test/store-records.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { LANDED_NEXT_COMMANDS } from './lot-next.constants.ts'
import { nextCommandsOf } from './lot-next.ts'
import { lotState } from './lot-state.ts'
import { REOPEN_FIX_NEXT } from './reopen-lot.constants.ts'

import { describe, expect, it } from 'vitest'

import type { CiRecord } from '../landing/ci-record.types.ts'
import type { LandedView } from '../landing/landed-view.types.ts'
import type { LotStateInput } from './store.types.ts'

const NAME = '0001-repo-branch'
const LANDED = 'a'.repeat(40)
const NEW_COMMIT = 'b'.repeat(40)
const LAND = `dialecte lot land ${NAME}`
const REVIEW = `dialecte lot review ${NAME} --no-open`
const APPROVE = `dialecte lot approve ${NAME} --by <who>`
const CLOSE = 'dialecte lot close 2026-11-08-feat-branch'

/** The next line of a failing record: the reopen station, the failing checks named. */
function fixNextOf(params: { failing: string }): string {
	return fillMessage({
		template: REOPEN_FIX_NEXT,
		values: { failing: params.failing, name: NAME },
	})
}

/** A lot ready through its change request #7: its hand-over entry pending and its landing recorded. */
const READY: LotStateInput = {
	identity: identityOf({ name: NAME }),
	transitions: [],
	answers: [],
	registryEntry: entryOf({ state: 'pending' }),
	abandonedMarker: undefined,
	runMarker: undefined,
	landing: { number: 7, url: 'https://host.test/pull/7' },
}

const CI_OK_PASSED = { name: 'ci-ok', outcome: 'passed', run: '111' } as const

/** The CI evidence of the landed head: the read `state`, its checks, green only for a green state. */
function evidenceOf(params: {
	state: CiRecord['state']
	checks?: CiRecord['checks']
}): NonNullable<LandedView['ci']> {
	return {
		schema: 1,
		at: '2026-11-27T10:00:00.000Z',
		by: 'review',
		number: 7,
		head: LANDED,
		state: params.state,
		checks: params.checks ?? (params.state === 'green' ? [CI_OK_PASSED] : []),
		green: params.state === 'green',
	}
}

/** The view of a lot landed at `LANDED`, its worktree at `LANDED` and clean unless said. */
function viewOf(overrides: Partial<LandedView> = {}): LandedView {
	return {
		head: LANDED,
		ci: undefined,
		approvedHeads: new Set(),
		worktree: { head: LANDED, dirty: false },
		...overrides,
	}
}

/** The next command of the ready lot with `landed`. */
function nextOf(params: { landed: LandedView | undefined; kept?: string }): {
	next: string | null
	also: string[]
} {
	return nextCommandsOf({
		input: READY,
		report: lotState(READY),
		kept: params.kept,
		landed: params.landed,
	})
}

describe('nextCommandsOf: a ready lot landing through its change request', () => {
	it.each<{ name: string; landed: LandedView; next: string }>([
		{
			name: 'row 1: a dirty worktree, at any head → commit first, whatever else holds',
			landed: viewOf({
				worktree: { head: NEW_COMMIT, dirty: true },
				ci: evidenceOf({ state: 'green' }),
				approvedHeads: new Set([LANDED]),
			}),
			next: fillMessage({ template: LANDED_NEXT_COMMANDS.commit, values: { name: NAME } }),
		},
		{
			name: 'row 2: tracked changes in the worktree at the landed head → commit through the hook, then land',
			landed: viewOf({
				worktree: { head: LANDED, dirty: true },
				ci: evidenceOf({
					state: 'failing',
					checks: [{ name: 'shard 2', outcome: 'failing', run: '111' }],
				}),
			}),
			next: `commit through the hook, then ${LAND}`,
		},
		{
			name: 'row 3: a failing record of the landed head → the failing check named, fix, commit, land (never gate --full)',
			landed: viewOf({
				ci: evidenceOf({
					state: 'failing',
					checks: [
						{ name: 'ci-ok', outcome: 'passed', run: '111' },
						{ name: 'shard 2', outcome: 'failing', run: '111' },
						{ name: 'docs', outcome: 'pending', run: '111' },
					],
				}),
			}),
			next: fixNextOf({ failing: 'shard 2' }),
		},
		{
			name: 'row 3: two failing checks → both named',
			landed: viewOf({
				ci: evidenceOf({
					state: 'failing',
					checks: [
						{ name: 'lint', outcome: 'failing', run: '111' },
						{ name: 'docs', outcome: 'failing', run: '111' },
					],
				}),
			}),
			next: fixNextOf({ failing: 'lint, docs' }),
		},
		{
			name: 'row 4: no record of the landed head → review it, which records the checks',
			landed: viewOf({ ci: undefined }),
			next: REVIEW,
		},
		{
			name: 'row 4: a pending record → review again',
			landed: viewOf({
				ci: evidenceOf({ state: 'pending', checks: [{ name: 'ci-ok', outcome: 'pending' }] }),
			}),
			next: REVIEW,
		},
		{
			name: 'row 4: a record that found no check → review again',
			landed: viewOf({ ci: evidenceOf({ state: 'none' }) }),
			next: REVIEW,
		},
		{
			name: 'W-21 lint alone, no ci-ok → review again, never approve',
			landed: viewOf({
				ci: evidenceOf({
					state: 'green',
					checks: [{ name: 'lint', outcome: 'passed', run: '111' }],
				}),
			}),
			next: REVIEW,
		},
		{
			name: 'W-21 lint alone with another head approved → review again',
			landed: viewOf({
				ci: evidenceOf({
					state: 'green',
					checks: [{ name: 'lint', outcome: 'passed', run: '111' }],
				}),
				approvedHeads: new Set([NEW_COMMIT]),
			}),
			next: REVIEW,
		},
		{
			name: 'ci-ok passed with another check pending → review again, never approve',
			landed: viewOf({
				ci: evidenceOf({
					state: 'pending',
					checks: [CI_OK_PASSED, { name: 'docs', outcome: 'pending', run: '111' }],
				}),
			}),
			next: REVIEW,
		},
		{
			name: 'W-21 ci-ok green beside a lint check → a person approves',
			landed: viewOf({
				ci: evidenceOf({
					state: 'green',
					checks: [{ name: 'lint', outcome: 'passed', run: '111' }, CI_OK_PASSED],
				}),
			}),
			next: APPROVE,
		},
		{
			name: 'row 5: green and no approval of the landed head → a person approves',
			landed: viewOf({ ci: evidenceOf({ state: 'green' }) }),
			next: APPROVE,
		},
		{
			name: 'row 5: green, only another head approved → a person approves',
			landed: viewOf({
				ci: evidenceOf({ state: 'green' }),
				approvedHeads: new Set([NEW_COMMIT]),
			}),
			next: APPROVE,
		},
		{
			name: 'row 6: green and approved at the landed head → land (it says merged, or nothing new)',
			landed: viewOf({
				ci: evidenceOf({ state: 'green' }),
				approvedHeads: new Set([LANDED]),
			}),
			next: LAND,
		},
		{
			name: 'a dirty state not read (the files only) → row 2 skipped: green, not approved',
			landed: viewOf({
				worktree: { head: LANDED, dirty: undefined },
				ci: evidenceOf({ state: 'green' }),
			}),
			next: APPROVE,
		},
	])('$name', ({ landed, next }) => {
		expect(nextOf({ landed })).toEqual({ next, also: [CLOSE] })
	})

	it('a new commit after a green record → land it, then review again: the new head has no record yet', () => {
		const pushed = viewOf({
			worktree: { head: NEW_COMMIT, dirty: false },
			ci: evidenceOf({ state: 'green' }),
		})
		const landedAgain = viewOf({
			head: NEW_COMMIT,
			worktree: { head: NEW_COMMIT, dirty: false },
			ci: undefined,
			approvedHeads: new Set([LANDED]),
		})

		expect([nextOf({ landed: pushed }).next, nextOf({ landed: landedAgain }).next]).toEqual([
			LAND,
			REVIEW,
		])
	})

	it('a lot kept on purpose → the rows still lead, `also` names no close', () => {
		expect(nextOf({ landed: viewOf({ ci: undefined }), kept: 'kept by decision' })).toEqual({
			next: REVIEW,
			also: [],
		})
	})

	it.each<{ name: string; landed: LandedView | undefined }>([
		{ name: 'no landed view', landed: undefined },
		{
			name: 'a landed view whose worktree is gone',
			landed: viewOf({ worktree: undefined, ci: evidenceOf({ state: 'green' }) }),
		},
	])('$name → today’s line: land again, with the close as the alternative', ({ landed }) => {
		expect(nextOf({ landed })).toEqual({ next: LAND, also: [CLOSE] })
	})
})

describe('nextCommandsOf: a working lot whose walk answers land', () => {
	const WORKING: LotStateInput = {
		identity: identityOf({ name: NAME }),
		transitions: [],
		answers: [],
		registryEntry: undefined,
		abandonedMarker: undefined,
		runMarker: undefined,
		landing: undefined,
	}

	it('the next command is lot land with the lot named', () => {
		expect(
			nextCommandsOf({
				input: WORKING,
				report: lotState(WORKING),
				station: {
					next: {
						kind: 'land',
						station: null,
						check: null,
						step: null,
						round: null,
						why: 'review approved, fast gate green: land the lot',
						unplaced: 0,
						noEnd: [],
					},
					run: null,
				},
				kept: undefined,
				landed: undefined,
			}).next,
		).toBe(LAND)
	})
})
