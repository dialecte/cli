/**
 * `lot snapshot` of a store lot whose drift read fails after the end tree is read: the snapshot stops with exit 1,
 * one line naming the verb once, and nothing written in the lot folder.
 */
import { readdirSync } from 'node:fs'

import { writeFiles } from '../../test/scratch-repository.ts'
import {
	createBriefTreeLot,
	overwrite,
	recordTestWriterEnd,
	snapshotLot,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The message the runtime's own parser gives for a `package.json` holding `text`. */
function parseErrorOf(text: string): string {
	try {
		JSON.parse(text)
	} catch (error) {
		return (error as Error).message
	}
	throw new Error(`${text} parses`)
}

describe(
	'lot snapshot: a drift read that fails after the end tree is read',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('src/a.ts modified and an unparsable package.json in the worktree, a snapshot → exit 1, the verb named once, no round files', () => {
			const lot = createBriefTreeLot()
			recordTestWriterEnd({ lot })
			overwrite({ lot, file: 'src/a.ts', text: 'export const a = 2\n' })
			writeFiles({ root: lot.worktree, files: { 'package.json': 'not json' } })
			const before = readdirSync(lot.lotFolder).sort()

			const answered = snapshotLot({ lot, round: 1 })

			expect({ answered, names: readdirSync(lot.lotFolder).sort() }).toEqual({
				answered: {
					exitCode: 1,
					output: `lot snapshot: ${parseErrorOf('not json')}`,
				},
				names: before,
			})
		})
	},
)
