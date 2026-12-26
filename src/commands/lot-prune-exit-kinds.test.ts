/** The keeps of the acts that close worktrees name their kind, and the exit code `lot prune` reads from it. */
import { spawnSync } from 'node:child_process'
import { appendFileSync, chmodSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	cardsLogOf,
	landingLotOf,
	removeLotWorktree,
	writeLandedFact,
} from '../../test/landing-lot.ts'
import { headOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import {
	lotPruneArgumentsOf,
	prunedItemsOf,
	recordedRoundOf,
	runRecordedRemovals,
} from '../../test/lot-prune-workspace.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createRecordingSpawner } from '../../test/worktree-pool.ts'
import { runLotPrune } from './lot-prune.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'
import type { RecordedRound } from '../../test/lot-prune-workspace.types.ts'

/** The read-only log case cannot run as root, which writes any file. */
const RUNS_AS_ROOT = process.getuid?.() === 0

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A store lot landed on main by a fast-forward, its landed fact written. */
function landedLot(): LandingLot {
	const lot = landingLotOf()
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: headOf(lot.worktree) })
	return lot
}

/** `landedLot` with a recorded round throwaway. */
function landedRound(): { lot: LandingLot; round: RecordedRound } {
	const lot = landingLotOf()
	const round = recordedRoundOf({ lot, round: 1, changed: { 'src/x.ts': 'export const x = 11\n' } })
	mergeOnOrigin({ repository: lot.repository, how: 'fast-forward' })
	writeLandedFact({ lot, tip: headOf(lot.worktree) })
	return { lot, round }
}

/** The cards log made read-only: an act that writes its removing line throws. */
function lockCardsLog(lot: LandingLot): void {
	const log = cardsLogOf(lot)
	mkdirSync(dirname(log), { recursive: true })
	appendFileSync(log, '')
	chmodSync(log, 0o444)
}

/**
 * A `git` first on PATH refusing the next `git worktree list` only: the one the closes read before anything moves,
 * which `failGitReadsOf` would also refuse to the rest of the run.
 */
function refuseFirstWorktreeList(): void {
	const real = spawnSync('command -v git', { shell: true, encoding: 'utf8' }).stdout.trim()
	const bin = temporaryFolder('dialecte-once-git-')
	const script = join(bin, 'git')
	writeFileSync(
		script,
		[
			'#!/bin/sh',
			'case "$*" in',
			`  *'worktree list'*) if mkdir '${join(bin, 'refused')}' 2>/dev/null; then`,
			"    echo 'fatal: this read is refused' >&2; exit 128; fi;;",
			'esac',
			`exec '${real}' "$@"`,
			'',
		].join('\n'),
	)
	chmodSync(script, 0o755)
	vi.stubEnv('PATH', `${bin}:${process.env.PATH ?? ''}`)
}

/** `lot prune <lot> --yes`, something changed once planned: its exit code and the items of the lot. */
function prunedWith(params: { lot: LandingLot; onPlanned: () => void }) {
	const result = runLotPrune(
		lotPruneArgumentsOf({
			lot: params.lot,
			argv: [params.lot.name, '--yes'],
			onPlanned: params.onPlanned,
		}),
	)
	return { exitCode: result.exitCode, items: prunedItemsOf({ result, lot: params.lot.name }) }
}

/** `lot prune <lot> --yes` run by another run, from the lot's main checkout. */
function pruneByAnotherRun(lot: LandingLot): void {
	runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name, '--yes'] }))
}

describe('lot prune: closes and the exit code', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('closeGoing, a worktree closed by another run -> gone', () => {
		const lot = landedLot()

		const { items } = prunedWith({ lot, onPlanned: () => pruneByAnotherRun(lot) })

		expect(items[`worktree ${lot.worktree}`]?.outcome).toEqual({
			kept: 'gone since the plan',
			keepKind: 'gone',
		})
	})

	it('closeWorktrees, a close that throws -> failed', () => {
		const lot = landedLot()

		const { items } = prunedWith({ lot, onPlanned: refuseFirstWorktreeList })

		expect(items[`worktree ${lot.worktree}`]?.outcome).toEqual({
			kept: 'git worktree list --porcelain: fatal: this read is refused',
			keepKind: 'failed',
		})
	})

	it.skipIf(RUNS_AS_ROOT)('actedOf, a throwaway act that throws -> failed', () => {
		const { lot, round } = landedRound()

		const { items } = prunedWith({ lot, onPlanned: () => lockCardsLog(lot) })

		expect(items[`throwaway ${round.path}`]?.outcome).toEqual({
			kept: expect.stringContaining('EACCES: permission denied, open '),
			keepKind: 'failed',
		})
	})

	it('wentWrong, every item removed meanwhile by another run -> exit 0', () => {
		const lot = landedLot()

		const { exitCode, items } = prunedWith({
			lot,
			onPlanned: function pruneMeanwhile() {
				const { spawner, calls } = createRecordingSpawner()
				// the worktree goes with the first run, its branch with the next, once git removed the worktree
				runLotPrune(lotPruneArgumentsOf({ lot, argv: [lot.name, '--yes'], spawner }))
				runRecordedRemovals(calls)
				pruneByAnotherRun(lot)
			},
		})

		expect({
			exitCode,
			kept: Object.values(items).map(
				(item) => item.outcome && 'kept' in item.outcome && item.outcome.kept,
			),
		}).toEqual({ exitCode: 0, kept: ['gone since the plan', 'gone since the plan'] })
	})

	it('wentWrong, one item kept as failed -> exit 1', () => {
		const lot = landedLot()
		removeLotWorktree(lot)
		const lock = join(
			realpathSync(lot.workspace.repository),
			'.git',
			'refs',
			'heads',
			'feat',
			'x.lock',
		)

		const { exitCode } = prunedWith({
			lot,
			onPlanned: function lockRef() {
				mkdirSync(dirname(lock), { recursive: true })
				writeFileSync(lock, '')
			},
		})

		expect(exitCode).toBe(1)
	})
})
