/**
 * `lot station start` where the kind guard cannot read git (FC-4a D6): the start stops with the read's own line on
 * standard error, exit 1, nothing written, and never the false "could not be written".
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runCliProcess } from '../../test/forged-cli-run.ts'
import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	workplaceOf,
} from '../../test/lot-station-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { stampLastEndTree } from '../../test/station-end-tree.ts'
import { STATION_TREE_ANCHOR_STATION } from '../../test/station-tree-lot.constants.ts'
import { createStationTreeLot, recordAnchorEnd } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A well-formed tree id that no repository holds. */
const UNHELD_TREE = '0123456789abcdef0123456789abcdef01234567'

type Row = {
	name: string
	/** Makes the lot and its Given. */
	given: () => StationLot
	/** What the start answers: `events` is the count of lines the start added. */
	expected: (lot: StationLot) => {
		exit: number | null
		stdout: string
		stderr: string | ReturnType<typeof expect.stringMatching>
		events: number
	}
}

const rows: Row[] = [
	{
		name: 'G9c: the anchor read fails',
		given: () => {
			const lot = createStationLot()
			workplaceOf({ lot })
			recordWalkUpTo({ lot, station: 'implementer', step: 1 })
			stampLastEndTree({ lot, tree: UNHELD_TREE })
			return lot
		},
		expected: (lot) => ({
			exit: 1,
			stdout: '',
			stderr: `lot station: the files changed after the last end of ${lot.name} cannot be read: git cat-file -e ${UNHELD_TREE} in ${lot.worktree}\n`,
			events: 0,
		}),
	},
	{
		name: 'G9d: HEAD unborn after the end',
		given: () => {
			const lot = createStationTreeLot()
			recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
			recordAnchorEnd({ lot })
			writeFileSync(join(lot.worktree, 'src/a.ts'), 'export const a = 2\n')
			git({ root: lot.worktree, args: ['checkout', '-q', '--orphan', 'other'] })
			return lot
		},
		expected: () => ({
			exit: 1,
			stdout: '',
			stderr: expect.stringMatching(
				/^git --no-optional-locks diff --name-only -z --no-renames HEAD: (?![\s\S]*could not be written)/,
			),
			events: 0,
		}),
	},
]

describe(
	'lot station start: the kind guard cannot read git (FC-4a)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(rows)('$name', async (row) => {
			const lot = row.given()
			const before = eventsOf(lot).length
			const run = await runCliProcess({
				argv: ['lot', 'station', lot.name, 'start', 'implementer', '--step', '1'],
				cwd: workplaceOf({ lot }),
				timeout: STORE_CASE_TIMEOUT,
			})
			expect({
				exit: run.exitCode,
				stdout: run.stdout,
				stderr: run.stderr,
				events: eventsOf(lot).length - before,
			}).toEqual(row.expected(lot))
		})
	},
)
