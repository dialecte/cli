/**
 * `lot station start` where the kind guard cannot read git (FC-4a D6): the start is refused with exit 2, the lines on
 * standard error naming the read and the route, nothing written, and never the false "could not be written".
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

const ROUTE = 'route: repair what that line names, then run this start again'

/** The head of the refusal of the implementer's start, up to the problem it names. */
function unreadHeadOf(lot: StationLot): string {
	return `lot station: the implementer station of ${lot.name} cannot start: a read its checks need failed: `
}

/** HEAD made a branch with no commit, after the anchor end and a changed production file. */
function givenHeadUnborn(): StationLot {
	const lot = createStationTreeLot()
	recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	recordAnchorEnd({ lot })
	writeFileSync(join(lot.worktree, 'src/a.ts'), 'export const a = 2\n')
	git({ root: lot.worktree, args: ['checkout', '-q', '--orphan', 'other'] })
	return lot
}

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
			// a HEAD that is no ref: git refuses the folder
			writeFileSync(join(lot.worktree, '.git', 'HEAD'), 'no ref\n')
			return lot
		},
		expected: (lot) => ({
			exit: 2,
			stdout: '',
			stderr: expect.stringMatching(
				new RegExp(
					`^${unreadHeadOf(lot)}git cat-file --batch-check in ${lot.worktree}[\\s\\S]*not a git repository[\\s\\S]*\\n${ROUTE}\\n$`,
				),
			),
			events: 0,
		}),
	},
	{
		name: 'G9d: HEAD unborn after the end',
		given: givenHeadUnborn,
		expected: (lot) => ({
			exit: 2,
			stdout: '',
			stderr: expect.stringMatching(
				new RegExp(
					`^${unreadHeadOf(lot)}git --no-optional-locks diff --name-only -z --no-renames HEAD: (?![\\s\\S]*could not be written)[\\s\\S]*\\n${ROUTE}\\n$`,
				),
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

		it('HEAD unborn after the end, --json -> exit 2, the error holding the read and the route, next null, no event', async () => {
			const lot = givenHeadUnborn()
			const before = eventsOf(lot).length

			const run = await runCliProcess({
				argv: ['lot', 'station', lot.name, 'start', 'implementer', '--step', '1', '--json'],
				cwd: workplaceOf({ lot }),
				timeout: STORE_CASE_TIMEOUT,
			})

			expect({
				exit: run.exitCode,
				stdout: run.stdout,
				document: run.stderr.startsWith('{') ? JSON.parse(run.stderr) : run.stderr,
				events: eventsOf(lot).length - before,
			}).toEqual({
				exit: 2,
				stdout: '',
				document: {
					schema: 1,
					error: expect.stringMatching(
						new RegExp(
							`^${unreadHeadOf(lot)}git --no-optional-locks diff --name-only -z --no-renames HEAD: [\\s\\S]*; ${ROUTE}$`,
						),
					),
					next: null,
				},
				events: 0,
			})
		})
	},
)
