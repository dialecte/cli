/**
 * `lot station start` while the package.json of the lot's worktree cannot be read, a file changed after the last end: the
 * kind guard cannot tell what the file is, so the start is refused with exit 2, the manifest reader's sentence and the
 * route on standard error, no event.
 */
import { runCliProcess } from '../../test/forged-cli-run.ts'
import { eventsOf, recordWalkUpTo, workplaceOf } from '../../test/lot-station-workspace.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STATION_TREE_ANCHOR_STATION } from '../../test/station-tree-lot.constants.ts'
import { createStationTreeLot, recordAnchorEnd } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'lot station start: the kind guard over a package.json that cannot be read',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			['no JSON', '{ not json\n', 'it is not JSON'],
			[
				'a dialecte.risk.high that is a text',
				'{ "dialecte": { "risk": { "high": "src/**" } } }\n',
				'"dialecte.risk.high" must be a list of globs',
			],
		])(
			'a production file changed since the last end, the package.json holding %s -> exit 2, the sentence naming the file and the route, no event',
			async (_name, text, words) => {
				const lot = createStationTreeLot()
				recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
				recordAnchorEnd({ lot })
				writeFiles({
					root: lot.worktree,
					files: { 'src/a.ts': 'export const a = 2\n', 'package.json': text },
				})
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
				}).toEqual({
					exit: 2,
					stdout: '',
					stderr: `lot station: the implementer station of ${lot.name} cannot start: a read its checks need failed: ${lot.worktree}/package.json cannot be read: ${words}; fix it, then run the command again\nroute: repair what that line names, then run this start again\n`,
					events: 0,
				})
			},
		)
	},
)
