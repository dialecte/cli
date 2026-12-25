/**
 * A copy of a worktree is taken only under the run lock of its folder: `takeSnapshot` asked for one while this process
 * does not hold that lock answers a programming error naming the folder, and writes nothing (no round, no partial).
 */
import { readdirSync } from 'node:fs'

import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { takeSnapshot } from './snapshot-round.ts'
import { readWorktreeState } from './worktree-state.ts'

import { describe, expect, it } from 'vitest'

const TAKEN_AT = new Date('2026-12-25T10:00:00.000Z')

/** The message `takeSnapshot` throws, or what it answered when it did not throw (a row then fails on its assertion). */
function snapshotAnswer(params: { root: string; folder: string; lockFolder: string }): string {
	try {
		const taken = takeSnapshot({
			root: params.root,
			folder: params.folder,
			round: 1,
			state: readWorktreeState(params.root),
			at: TAKEN_AT,
			lockFolder: params.lockFolder,
		})
		return `answered: ${JSON.stringify(taken)}`
	} catch (error) {
		return (error as Error).message
	}
}

describe('takeSnapshot under the run lock', () => {
	it('a snapshot asked for while this process holds no run lock on the folder (takeSnapshot) → the programming error naming the folder, nothing written', () => {
		const root = createScratchRepository({ 'a.ts': 'a\n' })
		writeFiles({ root, files: { 'a.ts': 'b\n' } })
		const folder = temporaryFolder('snapshot-no-lock-')

		const answer = snapshotAnswer({ root, folder, lockFolder: folder })

		expect({ answer, written: readdirSync(folder) }).toEqual({
			answer: `a snapshot of ${folder} was asked for without the run lock held: a programming error`,
			written: [],
		})
	})
})
