/**
 * The reopen round of a reopened lot (RW-1 design 3.4, 4.3, rows R1-R7): its snapshot and its reviewer start sit
 * outside the cap, one round further is refused as today, and `lot delta` on it diffs from the superseded head (no
 * "HEAD moved" refusal, no `--worktree`). Every Given is a raw record; the one verb under test is each row's When.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { writeRound } from '../../test/reopen-lot-rounds.ts'
import { CHANGED_FILE, SECOND_FILE, VERB_NOW } from '../../test/reopen-lot.constants.ts'
import {
	commitChange,
	reopenableLot,
	rewriteLandingHead,
	startIn,
	writeReopen,
} from '../../test/reopen-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { riskCapOf } from '../lib/risk/risk-records.ts'
import { REOPEN_LINES } from '../lib/store/reopen-lot.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReadyLot } from '../../test/landed-status-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: () => Case }

/** A lot whose cap `c` is spent: rounds 1..c written raw (approved on c), a reopen at round c+1. */
function reopenedAtCap(): { lot: ReadyLot; cap: number } {
	const lot = reopenableLot()
	const { cap } = riskCapOf({ folder: lot.lotFolder })
	for (let round = 1; round <= cap; round += 1)
		writeRound({ lot, round, verdict: round === cap ? 'approve' : 'fix-then-repass' })
	writeReopen({ lot, round: cap + 1 })
	return { lot, cap }
}

/** `lot <verb> <lot> ...words` run in the lot's worktree. */
function lotVerb(params: { lot: ReadyLot; words: string[] }) {
	return runLot({
		cwd: params.lot.worktree,
		argv: [params.words[0], LOT_NAME, ...params.words.slice(1)],
		now: VERB_NOW,
	})
}

/** A lot at head H holding round 1 (approved) and a reopen at round 2, then a commit X that changes `src/x.ts`. */
function reopenedAfterCommit(params: { withRoundOne: boolean }): { lot: ReadyLot; round: number } {
	const lot = reopenableLot()
	if (params.withRoundOne) {
		// round 1's base is H; a second land moved the landed head to a later commit, so the superseded head is not H
		writeRound({ lot, round: 1, verdict: 'approve' })
		const landed = commitChange({ lot, file: SECOND_FILE })
		rewriteLandingHead({ lot, head: landed })
	}
	const round = params.withRoundOne ? 2 : 1
	writeReopen({ lot, round })
	commitChange({ lot, file: CHANGED_FILE })
	writeRound({ lot, round })
	return { lot, round }
}

/** `lot delta` of the round as JSON: the exit code and the paths of its files. */
function deltaFacts(params: { lot: ReadyLot; round: number; extra?: string[] }) {
	const result = lotVerb({
		lot: params.lot,
		words: ['delta', '--round', String(params.round), '--json', ...(params.extra ?? [])],
	})
	const files =
		result.exitCode === 0
			? (JSON.parse(result.output) as { files: { path: string }[] }).files.map((file) => file.path)
			: undefined
	return { result, files }
}

const ROWS: Row[] = [
	{
		name: 'R1: the reopen round c+1 is snapshotted above the cap',
		run: function snapshotAboveCap() {
			const { lot, cap } = reopenedAtCap()

			const result = lotVerb({ lot, words: ['snapshot', '--round', String(cap + 1)] })

			return {
				observed: {
					exitCode: result.exitCode,
					written: existsSync(join(lot.lotFolder, `round-${cap + 1}`)),
				},
				expected: { exitCode: 0, written: true },
			}
		},
	},
	{
		name: 'R2: the reviewer of the reopen round c+1 starts above the cap',
		run: function reviewerAboveCap() {
			const { lot, cap } = reopenedAtCap()
			writeRound({ lot, round: cap + 1 })

			const result = startIn({
				lot,
				words: ['start', 'reviewer', '--round', String(cap + 1)],
				now: VERB_NOW,
			})

			const last = readEvents({ file: join(lot.lotFolder, STORE_FILES.events) }).events.at(-1)

			return {
				observed: {
					exitCode: result.exitCode,
					last: { kind: last?.kind, station: last?.station, round: last?.round },
				},
				expected: {
					exitCode: 0,
					last: { kind: 'station.start', station: 'reviewer', round: cap + 1 },
				},
			}
		},
	},
	{
		name: 'R3: one round further than the reopen round is refused, nothing written',
		run: function snapshotBeyondReopenRound() {
			const { lot, cap } = reopenedAtCap()
			writeRound({ lot, round: cap + 1 })

			const result = lotVerb({ lot, words: ['snapshot', '--round', String(cap + 2)] })

			return {
				observed: {
					exitCode: result.exitCode,
					written: existsSync(join(lot.lotFolder, `round-${cap + 2}`)),
				},
				expected: { exitCode: 2, written: false },
			}
		},
	},
	{
		name: 'R4: delta of round 2 diffs from the superseded head: one file, no "HEAD moved"',
		run: function deltaFromSupersededHead() {
			const { lot, round } = reopenedAfterCommit({ withRoundOne: true })

			const { result, files } = deltaFacts({ lot, round })

			return {
				observed: { exitCode: result.exitCode, files, moved: result.output.includes('HEAD moved') },
				expected: { exitCode: 0, files: [CHANGED_FILE], moved: false },
			}
		},
	},
	{
		name: 'R5: delta of a reopen round with --worktree is refused, naming the plain form',
		run: function deltaWorktreeRefused() {
			const { lot, round } = reopenedAfterCommit({ withRoundOne: true })

			const { result } = deltaFacts({ lot, round, extra: ['--worktree'] })

			return {
				observed: { exitCode: result.exitCode, line: result.output.trim() },
				expected: {
					exitCode: 1,
					line: fillMessage({
						template: REOPEN_LINES.deltaNoWorktree,
						values: { round: String(round), lot: LOT_NAME },
					}),
				},
			}
		},
	},
	{
		name: 'R6: delta of reopen round 1 (no round before the reopen) takes round 1: one file',
		run: function deltaRoundOne() {
			const { lot, round } = reopenedAfterCommit({ withRoundOne: false })

			const { result, files } = deltaFacts({ lot, round })

			return {
				observed: { exitCode: result.exitCode, files },
				expected: { exitCode: 0, files: [CHANGED_FILE] },
			}
		},
	},
	{
		name: 'R7: delta of a fix round 3 after the reopen round 2 keeps today path: round-2.base against HEAD, no file',
		run: function deltaFixRound() {
			const { lot } = reopenedAfterCommit({ withRoundOne: true })
			writeRound({ lot, round: 3 })

			const { result, files } = deltaFacts({ lot, round: 3 })

			return {
				observed: { exitCode: result.exitCode, files },
				expected: { exitCode: 0, files: [] },
			}
		},
	},
]

describe(
	'dialecte lot snapshot, station and delta: the reopen round',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$name', ({ run }) => {
			const { observed, expected } = run()

			expect(observed).toEqual(expected)
		})
	},
)
