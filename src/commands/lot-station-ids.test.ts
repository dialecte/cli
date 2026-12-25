/**
 * `lot station` and the lot an id names (33L0 case 14): an index two stores hold is refused, listing both full
 * names, and nothing is written in either; the command map lists the verb. A start the verb accepts carries the
 * `ordered` mark the cli writes (NXT-1 D2, D4), whatever the request says.
 */
import { existsSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { STATION } from '../../test/lot-station-workspace.constants.ts'
import { createStationLot, eventsOf, station } from '../../test/lot-station-workspace.ts'
import {
	addWorktreeFolder,
	createWorkspaceWithLots,
	writeStoreListFile,
} from '../../test/lot-stores.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const FIVE_C = '0005-repo-c'

/** Two stores each holding the index 0005, and a folder that belongs to neither. */
function twoStoresWithTheSameIndex() {
	const first = createWorkspaceWithLots({ names: ['0005-repo-b'] })
	const second = createWorkspaceWithLots({ names: ['0005-repo-c'] })
	writeStoreListFile({
		stores: [first, second].map((each) => realpathSync(each.workspace.store)),
	})
	return {
		eventFiles: [first, second].map((each) =>
			join(Object.values(each.folders)[0], STORE_FILES.events),
		),
		third: realpathSync(temporaryFolder('third-')),
		firstRepository: first.workspace.repository,
		/** The worktree of the lot `0005-repo-c`, which its identity names and no setup makes: made when asked. */
		worktreeOfC: () =>
			addWorktreeFolder({ workspace: second.workspace, folderName: '0005-repo-c' }),
		/** The path the identity of `0005-repo-c` names as its worktree, as written. */
		namedWorktreeOfC: join(second.workspace.workspace, '.worktrees', '0005-repo-c'),
	}
}

describe(
	'lot station: an index that two stores hold (case 14)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('the index 0005 from a third folder → exit 2 listing both full names, nothing written in either', () => {
			const { eventFiles, third } = twoStoresWithTheSameIndex()

			expect(
				((result) => ({
					exitCode: result.exitCode,
					namesBoth: ['0005-repo-b', '0005-repo-c'].every((name) =>
						String(JSON.parse(result.output).error).includes(name),
					),
					next: JSON.parse(result.output).next,
					written: eventFiles.map((file) => existsSync(file)),
				}))(runLot({ cwd: third, argv: ['station', '0005', 'start', STATION, '--json'] })),
			).toEqual({ exitCode: 2, namesBoth: true, next: null, written: [false, false] })
		})

		it('the index 0005 from inside the first store repository → exit 2 listing both, not that store own lot', () => {
			const { eventFiles, firstRepository } = twoStoresWithTheSameIndex()

			expect(
				((result) => ({
					exitCode: result.exitCode,
					namesBoth: ['0005-repo-b', '0005-repo-c'].every((name) =>
						String(JSON.parse(result.output).error).includes(name),
					),
					written: eventFiles.map((file) => existsSync(file)),
				}))(
					runLot({
						cwd: firstRepository,
						argv: ['station', '0005', 'start', STATION, '--json'],
					}),
				),
			).toEqual({ exitCode: 2, namesBoth: true, written: [false, false] })
		})

		it("the full name 0005-repo-c from the lot's worktree → recorded in that lot only", () => {
			const { eventFiles, worktreeOfC } = twoStoresWithTheSameIndex()
			const worktree = worktreeOfC()

			expect(
				((result) => ({
					exitCode: result.exitCode,
					written: eventFiles.map((file) => existsSync(file)),
				}))(
					runLot({ cwd: worktree, argv: ['station', '0005-repo-c', 'start', STATION, '--json'] }),
				),
			).toEqual({ exitCode: 0, written: [false, true] })
		})

		it('the full name 0005-repo-c from the third folder → refused, naming the lot worktree to run it in, nothing written in either', () => {
			const { eventFiles, third, namedWorktreeOfC, worktreeOfC } = twoStoresWithTheSameIndex()
			worktreeOfC()

			expect(
				((result) => ({
					exitCode: result.exitCode,
					error: JSON.parse(result.output).error,
					written: eventFiles.map((file) => existsSync(file)),
				}))(runLot({ cwd: third, argv: ['station', '0005-repo-c', 'start', STATION, '--json'] })),
			).toEqual({
				exitCode: 2,
				error: `lot station writes into lot ${FIVE_C}: run it in its worktree: cd ${namedWorktreeOfC} && npx --no-install dialecte lot station ${FIVE_C} start ${STATION} --json`,
				written: [false, false],
			})
		})
	},
)

describe('the command map: lot station', () => {
	it('the end usage names no key flag: an end names its run and takes its start key', () => {
		const end = COMMAND_MAP.lot.usage.find((line) =>
			line.startsWith('dialecte lot station <id> end'),
		)

		expect(['--step', '--round', '--attempt'].filter((flag) => end?.includes(flag))).toEqual([])
	})

	it('the lot usage lists the four forms of the verb', () => {
		expect(COMMAND_MAP.lot.usage.filter((line) => line.startsWith('dialecte lot station'))).toEqual(
			[
				expect.stringMatching(/^dialecte lot station <id> start <station>/),
				expect.stringMatching(/^dialecte lot station <id> end <station> --run <run> /),
				expect.stringMatching(/^dialecte lot station <id> --from <file\.json>/),
				expect.stringMatching(
					/^dialecte lot station <id> skip <station> .*--by <who> --reason <text>/,
				),
			],
		)
	})

	it('the end usage line reaches --event (the identity flags are spelled or defined)', () => {
		expect(
			COMMAND_MAP.lot.usage.find((line) => line.startsWith('dialecte lot station <id> end ')),
		).toContain('--event')
	})

	it('the lot notes describe the verb', () => {
		expect(
			(COMMAND_MAP.lot.notes ?? []).filter((note) => note.startsWith('station - ')),
		).toHaveLength(1)
	})

	it('the lot exit codes list the exits 1 and 2 of the verb', () => {
		expect(COMMAND_MAP.lot.exitCodes.filter((line) => /^[12] +.*\bstation\b/.test(line))).toEqual([
			expect.stringMatching(/^1 +.*station/),
			expect.stringMatching(/^2 +.*station/),
		])
	})

	it('the rendered lot usage names the verb', () => {
		expect(renderLotUsage()).toContain('station <id> start <station>')
	})
})

/** The words of each accepted start: the `lot station` words that start a station on a working lot. */
const ORDERED_ROWS: [string, string[]][] = [
	[
		'start test-writer --step 1 on a working lot -> the start written with ordered: true',
		['start', 'test-writer', '--step', '1'],
	],
	[
		'start eval-runner (a name outside the walk, not enforced) -> also written with ordered: true',
		['start', 'eval-runner'],
	],
]

describe(
	'lot station start: the ordered mark the cli writes',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ORDERED_ROWS)('%s', (_title, words) => {
			const lot = createStationLot()

			const result = station(lot, words)

			expect({
				exitCode: result.exitCode,
				ordered: eventsOf(lot).map((event) => (event as unknown as { ordered?: unknown }).ordered),
			}).toEqual({ exitCode: 0, ordered: [true] })
		})

		it('a --from file carrying "ordered": false -> refused by name, exit 2, nothing written (a request never sets it)', () => {
			const lot = createStationLot()
			const file = join(lot.workspace.workspace, 'start.json')
			writeFileSync(
				file,
				JSON.stringify({ phase: 'start', station: 'test-writer', step: 1, ordered: false }),
			)

			const result = station(lot, ['--from', file])

			expect({
				exitCode: result.exitCode,
				output: result.output,
				written: eventsOf(lot).length,
			}).toEqual({
				exitCode: 2,
				output: 'lot station: refused\nordered is set by the walk, not by a request',
				written: 0,
			})
		})
	},
)
