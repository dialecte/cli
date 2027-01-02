/**
 * Whether a lot landed is read against the branch its record names: origin's copy of it where the repository has an
 * origin, whatever a checkout's settings or local branches say; a landed fact on record answers first.
 */
import { replaceRecord } from '../../../test/damaged-lot-workspace.ts'
import {
	LANDING_LOT_BRANCH,
	LANDING_NOW,
	LANDING_LOT,
} from '../../../test/landing-lot.constants.ts'
import {
	closeArgumentsOf,
	closeOutcomesOf,
	landingLotOf,
	writeLandedFact,
} from '../../../test/landing-lot.ts'
import { landingHostOf, mergeOnOrigin } from '../../../test/landing-repository.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runLotClose } from '../../commands/lot-close.ts'
import { readIdentity } from '../store/identity.ts'
import { readLotLanding } from './lot-landing.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The lot's record naming `base` over the ref and commit the start wrote. */
function recordBase(params: { lot: LandingLot; base: { ref?: string; branch?: string } }): void {
	const { lotFolder } = params.lot
	const identity = readIdentity({ lotFolder })
	replaceRecord({
		folder: lotFolder,
		name: 'identity.json',
		text: JSON.stringify({ ...identity, base: { ...identity?.base, ...params.base } }),
	})
}

/** The record of a start before the branch was written, its base a short commit. */
function recordOlderAtCommit(lot: LandingLot): void {
	recordBase({ lot, base: { ref: lot.repository.cut.slice(0, 7) } })
}

/** Local main moved to the lot's tip: nothing of it on origin. */
function moveLocalMain(lot: LandingLot): void {
	git({ root: lot.workspace.repository, args: ['update-ref', 'refs/heads/main', lot.tip] })
}

/** What the reader answers of the lot: its state's kind, or its refusal. */
function readingOf(params: { lot: LandingLot; root?: string }) {
	const landing = readLotLanding({
		lotFolder: params.lot.lotFolder,
		...(params.root !== undefined && { root: params.root }),
	})
	return 'refusal' in landing ? { refusal: landing.refusal } : { kind: landing.state.kind }
}

/** The refusal of a lot whose branch is no commit on origin. */
function noCommitOf(branch: string): string {
	return `${LANDING_LOT} lands on ${branch}, and origin/${branch} is no commit here: run git fetch origin, or restore the branch`
}

describe('readLotLanding: the branch of the record', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; arrange: (lot: LandingLot) => { root?: string } | void; kind: string }>([
		{
			name: 'a record on main, local main at the lot tip, nothing on origin -> not landed',
			arrange: function localMainMoved(lot) {
				recordBase({ lot, base: { branch: 'main' } })
				moveLocalMain(lot)
			},
			kind: 'unlanded',
		},
		{
			name: 'an older record at a commit, local main at the lot tip, nothing on origin -> not landed',
			arrange: function olderLocalMainMoved(lot) {
				recordOlderAtCommit(lot)
				moveLocalMain(lot)
			},
			kind: 'unlanded',
		},
		{
			name: 'asked from a checkout whose package names the lot branch as base -> not landed',
			arrange: function askedFromTheWorktree(lot) {
				recordBase({ lot, base: { branch: 'main' } })
				writeFiles({
					root: lot.worktree,
					files: {
						'package.json': `${JSON.stringify({ name: 'scratch', dialecte: { baseBranch: LANDING_LOT_BRANCH } })}\n`,
					},
				})
				return { root: lot.worktree }
			},
			kind: 'unlanded',
		},
		{
			name: 'a record on trunk, the lot on origin trunk only -> landed',
			arrange: function landedOnTrunk(lot) {
				recordBase({ lot, base: { branch: 'trunk' } })
				git({
					root: lot.workspace.repository,
					args: ['push', '-q', 'origin', `${LANDING_LOT_BRANCH}:trunk`],
				})
			},
			kind: 'merged',
		},
		{
			name: 'no origin, the lot merged into local main -> landed',
			arrange: function noOrigin(lot) {
				recordBase({ lot, base: { branch: 'main' } })
				const root = lot.workspace.repository
				git({ root, args: ['remote', 'remove', 'origin'] })
				git({ root, args: ['merge', '-q', '--ff-only', LANDING_LOT_BRANCH] })
			},
			kind: 'merged',
		},
		{
			name: 'an older record at a commit, the lot merged on origin -> landed',
			arrange: function olderMerged(lot) {
				recordOlderAtCommit(lot)
				mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
			},
			kind: 'merged',
		},
		{
			name: 'a landed fact on record, origin without the branch -> landed',
			arrange: function factFirst(lot) {
				recordBase({ lot, base: { branch: 'gone' } })
				writeLandedFact({ lot, tip: lot.tip })
			},
			kind: 'merged',
		},
	])('$name', ({ arrange, kind }) => {
		const lot = landingLotOf()
		const asked = arrange(lot) ?? {}

		expect(readingOf({ lot, ...asked })).toStrictEqual({ kind })
	})

	it.each<{ name: string; arrange: (lot: LandingLot) => void }>([
		{
			name: 'origin without the branch and no landed fact -> refused, the way out named',
			arrange: function noBranchAtAll() {},
		},
		{
			name: 'the branch held locally and not by origin -> refused, the local one not read',
			arrange: function heldLocally(lot) {
				git({ root: lot.workspace.repository, args: ['branch', 'gone', lot.tip] })
			},
		},
	])('$name', ({ arrange }) => {
		const lot = landingLotOf()
		recordBase({ lot, base: { branch: 'gone' } })
		arrange(lot)

		expect(readingOf({ lot })).toStrictEqual({ refusal: noCommitOf('gone') })
	})

	it('lot close of an older record at a commit, merged on origin -> closed', () => {
		const lot = landingLotOf()
		recordOlderAtCommit(lot)
		mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
		const { host } = landingHostOf({})

		const closed = runLotClose({
			...closeArgumentsOf({ lot, names: [lot.name], host }),
			now: LANDING_NOW,
		})

		expect(closeOutcomesOf(closed).map((outcome) => outcome.closed)).toStrictEqual([true])
	})
})
