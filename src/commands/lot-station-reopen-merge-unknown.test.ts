/**
 * `lot station start --reopen` of a landed lot whose landing cannot be read: whether it is merged is not known, so the
 * start is refused naming why, nothing written; a landing read as not merged reopens it.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { reopenableLot, startIn } from '../../test/reopen-lot.ts'
import {
	approvedQueuedHost,
	recordsOf,
	reopenWords,
	stateNameOf,
} from '../../test/reopen-station.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { OWN_COMMITS_FILE } from '../lib/landing/own-commits.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReadyLot } from '../../test/landed-status-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A `--reopen` start of `lot` against `recording`: the answer and what it wrote. */
function reopenWith(params: { lot: ReadyLot; recording: ReturnType<typeof recordingHost> }) {
	const { lot, recording } = params
	const before = recordsOf(lot)
	const answered = startIn({ lot, words: reopenWords(), host: recording.host })
	const after = recordsOf(lot)
	return {
		exitCode: answered.exitCode,
		output: answered.output,
		events: after.events.length - before.events.length,
		transitions: after.transitions.length - before.transitions.length,
		state: stateNameOf(lot),
		hostCalls: recording.calls,
	}
}

function removeRefs(params: { lot: ReadyLot; refs: string[] }): void {
	for (const ref of params.refs)
		git({ root: params.lot.workspace.repository, args: ['update-ref', '-d', ref] })
}

describe(
	'lot station start --reopen: whether the lot is merged',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			[
				'its branch ref gone',
				function removeBranch(lot: ReadyLot) {
					removeRefs({ lot, refs: ['refs/heads/feat/x'] })
				},
				'the branch feat/x does not resolve',
			],
			[
				'every base ref gone',
				function removeBase(lot: ReadyLot) {
					removeRefs({ lot, refs: ['refs/heads/main', 'refs/remotes/origin/main'] })
				},
				'no base branch found (no dialecte.baseBranch, no origin/HEAD, no main, no master): name it as dialecte.baseBranch in package.json',
			],
			[
				'its record of own commits a folder',
				function blockOwnCommits(lot: ReadyLot) {
					mkdirSync(join(lot.lotFolder, OWN_COMMITS_FILE))
				},
				'EISDIR: illegal operation on a directory, read',
			],
		])('%s -> refused naming why, nothing written', (_name, given, reason) => {
			const lot = reopenableLot()
			// an approved head waits in the queue: a reopen that went on would take it out of it
			const recording = approvedQueuedHost({ lot })
			given(lot)

			const observed = reopenWith({ lot, recording })

			expect(observed).toEqual({
				exitCode: 2,
				output: `lot station: whether ${LOT_NAME} is merged is not known: ${reason}: nothing was written; repair what this line names, then run the start again`,
				events: 0,
				transitions: 0,
				state: 'ready',
				hostCalls: [],
			})
		})

		// guard: green at the base too
		it('both refs read and the lot not merged -> reopened', () => {
			const lot = reopenableLot()

			const observed = reopenWith({ lot, recording: recordingHost() })

			const run = recordsOf(lot).events.at(-1)?.run
			expect(observed).toEqual({
				exitCode: 0,
				output: [
					`lot station: ${LOT_NAME} test-writer started, run ${run}`,
					`lot station: ${LOT_NAME} reopened: change request #7, landed at ${lot.head.slice(0, 12)}, is superseded; the lot reads working until lot land lands it again (reopen review round 1)`,
					`next: dialecte lot station ${LOT_NAME} end test-writer --run ${run}`,
				].join('\n'),
				events: 1,
				transitions: 1,
				state: 'working',
				hostCalls: [],
			})
		})
	},
)
