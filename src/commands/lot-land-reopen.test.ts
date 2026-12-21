/** `dialecte lot land` of a reopened lot: it marks the lot ready again (RW-1 design 3.1), and the inbox stops listing it. */
import { chmodSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { inboxIn } from '../../test/inbox-workspace.ts'
import { lotStateNameOf } from '../../test/landing-lot.ts'
import { STARTED_LEFT_FILE, STARTED_SECOND_FILE } from '../../test/reopen-lot.constants.ts'
import {
	commitChange,
	landedStartedLot,
	originTipOf,
	reopenableLot,
	writeReadyMark,
	writeReopen,
} from '../../test/reopen-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { LANDING_FILE } from '../lib/handover/land-lot.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { READY_AGAIN_REASON, REOPEN_LAND_LINES } from '../lib/store/reopen-lot.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { readTransitions } from '../lib/store/transitions.ts'
import { INBOX_WHAT } from './inbox.constants.ts'
import { runLotLand } from './lot-land.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandedStartedLot } from '../../test/reopen-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** `lot land` of the landed lot again, with the host it landed with. */
function landAgain(landed: LandedStartedLot) {
	return runLotLand({
		cwd: landed.lot.workspace.repository,
		argv: [landed.lot.name],
		host: landed.recording.host,
	})
}

/** The last transition's state, cause kind, author and reason. */
function lastTransitionOf(landed: LandedStartedLot) {
	const last = readTransitions({ lotFolder: landed.lot.lotFolder }).at(-1)
	return {
		state: last?.state,
		kind: last?.cause.kind,
		by: last?.cause.by,
		reason: last?.cause.reason,
	}
}

/** What the ready mark of a land at `head` reads. */
function readyMarkAt(head: string) {
	return {
		state: 'ready',
		kind: 'ready',
		by: 'engine',
		reason: fillMessage({
			template: READY_AGAIN_REASON,
			values: { head: head.slice(0, SHORT_SHA_LENGTH) },
		}),
	}
}

type Case = { observed: unknown; expected: unknown }

type Row = { name: string; run: () => Case }

const ROWS: Row[] = [
	{
		name: 'L1: landed, reopened, a commit X, landed again with the same host -> X pushed to the same change request, last transition ready, the lot reads ready',
		run: function landedAgainAfterReopen() {
			const landed = landedStartedLot()
			writeReopen({ lot: landed.lot })
			const commit = commitChange({ lot: landed.lot, file: STARTED_SECOND_FILE })

			const result = landAgain(landed)

			return {
				observed: {
					exitCode: result.exitCode,
					opened: landed.recording.calls.filter((call) => call.startsWith('open ')).length,
					origin: originTipOf(landed.lot),
					last: lastTransitionOf(landed),
					lot: lotStateNameOf(landed.lot),
				},
				expected: {
					exitCode: 0,
					opened: 1,
					origin: commit,
					last: readyMarkAt(commit),
					lot: 'ready',
				},
			}
		},
	},
	{
		name: 'L2: landed, never reopened, landed again -> no transition written',
		run: function landedAgainWithoutReopen() {
			const landed = landedStartedLot()
			const before = readTransitions({ lotFolder: landed.lot.lotFolder }).length

			const result = landAgain(landed)

			return {
				observed: {
					exitCode: result.exitCode,
					transitions: readTransitions({ lotFolder: landed.lot.lotFolder }).length,
				},
				expected: { exitCode: 0, transitions: before },
			}
		},
	},
	{
		name: 'L3: landed, reopened, an untracked file, landed again -> refused (exit 1), the last transition is the reopen, the lot reads working',
		run: function refusedLandOfReopened() {
			const landed = landedStartedLot()
			writeReopen({ lot: landed.lot })
			writeFiles({ root: landed.lot.worktree, files: { [STARTED_LEFT_FILE]: 'export {}\n' } })

			const result = landAgain(landed)

			return {
				observed: {
					exitCode: result.exitCode,
					last: lastTransitionOf(landed),
					lot: lotStateNameOf(landed.lot),
				},
				expected: {
					exitCode: 1,
					last: expect.objectContaining({ state: 'working', kind: 'reopen' }),
					lot: 'working',
				},
			}
		},
	},
	{
		name: 'L6: landed, reopened, then marked ready, landed again -> no second ready mark written',
		run: function landedAgainAfterMark() {
			const landed = landedStartedLot()
			writeReopen({ lot: landed.lot })
			writeReadyMark({ lot: landed.lot, head: landed.head })
			const before = readTransitions({ lotFolder: landed.lot.lotFolder }).length

			const result = landAgain(landed)

			return {
				observed: {
					exitCode: result.exitCode,
					transitions: readTransitions({ lotFolder: landed.lot.lotFolder }).length,
				},
				expected: { exitCode: 0, transitions: before },
			}
		},
	},
	{
		name: 'L5: landed, reopened, no new commit, landed again -> the last transition is a ready mark, the lot reads ready',
		run: function landedAgainWithoutCommit() {
			const landed = landedStartedLot()
			writeReopen({ lot: landed.lot })

			const result = landAgain(landed)

			return {
				observed: {
					exitCode: result.exitCode,
					last: lastTransitionOf(landed),
					lot: lotStateNameOf(landed.lot),
				},
				expected: { exitCode: 0, last: readyMarkAt(landed.head), lot: 'ready' },
			}
		},
	},
]

/** The rows that make the transitions folder read-only: a folder mode the owner cannot write is a POSIX notion. */
const READ_ONLY_ROWS: Row[] = [
	{
		name: 'L4: landed, reopened, a commit X, the transitions folder read-only, landed again -> exit 1 naming the unrecorded ready mark, landing.json at X',
		run: function readyMarkNotWritten() {
			const landed = landedStartedLot()
			writeReopen({ lot: landed.lot })
			const commit = commitChange({ lot: landed.lot, file: STARTED_SECOND_FILE })
			const folder = join(landed.lot.lotFolder, STORE_FILES.transitions)
			chmodSync(folder, 0o555)
			try {
				const result = landAgain(landed)

				return {
					observed: {
						exitCode: result.exitCode,
						line: result.output.includes(
							fillMessage({
								template: REOPEN_LAND_LINES.readyUnrecorded,
								values: {
									lot: landed.lot.name,
									head: commit.slice(0, SHORT_SHA_LENGTH),
								},
							}),
						),
						landed: (
							JSON.parse(readFileSync(join(landed.lot.lotFolder, LANDING_FILE), 'utf8')) as {
								head: string
							}
						).head,
					},
					expected: { exitCode: 1, line: true, landed: commit },
				}
			} finally {
				chmodSync(folder, 0o755)
			}
		},
	},
]

describe('dialecte lot land: a reopened lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$name', ({ run }) => {
		const { observed, expected } = run()

		expect(observed).toEqual(expected)
	})

	// Windows has no read-only folder mode for the owner
	it.skipIf(process.platform === 'win32').each(READ_ONLY_ROWS)('$name', ({ run }) => {
		const { observed, expected } = run()

		expect(observed).toEqual(expected)
	})
})

describe('dialecte inbox: a reopened lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('I1: a ready lot reopened -> no line of the ready group names it', () => {
		const lot = reopenableLot()
		writeReopen({ lot })

		const result = inboxIn({ cwd: lot.workspace.repository })

		expect({
			exitCode: result.exitCode,
			lines: result.output.split('\n').filter((line) => line.includes(INBOX_WHAT.ready)),
		}).toEqual({ exitCode: 1, lines: [] })
	})
})
