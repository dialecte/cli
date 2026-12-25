/**
 * `lot revised` needs a running test-writer station: the verb resolves the worktree's lot, reads its
 * station state and refuses unless a `test-writer` station is running; when one runs it writes the `lot.json` entry and
 * appends `{ entry, reason, at, station: { start } }` to the lot store's `revisions.jsonl`. Outside a lot's own worktree,
 * in a simulated lot, or with no lot found: refused, nothing written. `--remove` follows the same rule and appends a
 * `removed` line.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { rebuiltLot, reviewThrowawayOf } from '../../test/carry-tdd-workspace.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import {
	createStationLot,
	recordWalkUpTo,
	recordWalkUpToSnapshot,
	withRunTokenIn,
} from '../../test/lot-station-workspace.ts'
import { judgingCallOf } from '../../test/runner-attestation.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { lotStation } from './lot-station.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

// the workspaces stub XDG_STATE_HOME into the test's folder (createBriefWorkspace); restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The store file `lot revised` appends its evidence to. */
const REVISIONS_FILE = 'revisions.jsonl'

const FILE = 'src/dataflow/add.test.ts'
const PRODUCTION = 'src/dataflow/add.ts'
const CASE = `${FILE}::add > one plus two → three`
const REASON = 'the assertion named the wrong total'
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const TEST = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')

const STATION_START = new Date('2026-11-27T09:00:00.000Z')
const STATION_END = new Date('2026-11-27T09:30:00.000Z')
const REVISED_AT = new Date('2026-11-27T09:10:00.000Z')
const AFTER_END = new Date('2026-11-27T10:00:00.000Z')

/** A real lot (started without `--from`) whose worktree holds the add case, done. */
async function lotWithCase(): Promise<RebuiltLot> {
	return rebuiltLot({
		source: { canned: true },
		rebuilt: { [PRODUCTION]: DONE, [FILE]: TEST },
		from: false,
	})
}

/** The lot's full name: its store folder's name. */
function nameOf(lot: RebuiltLot): string {
	return basename(lot.lotFolder)
}

/** `lot station <lot> start|end <station>` from the lot's worktree at `now`. */
function stationVerb(params: {
	lot: RebuiltLot
	words: string[]
	now: Date
}): ReturnType<typeof runLot> {
	return runLot({
		cwd: params.lot.worktree,
		argv: ['station', nameOf(params.lot), ...params.words],
		now: params.now,
	})
}

/** `lot revised <words>` from `cwd` at `now`, through the lot command's async entry. */
function revised(params: {
	cwd: string
	words: string[]
	now?: Date
}): ReturnType<typeof lotCommand> {
	return lotCommand({
		cwd: params.cwd,
		argv: ['revised', ...params.words],
		now: params.now ?? REVISED_AT,
	})
}

/** The lines of a text, empty ones left out. */
function linesOf(text: string): string[] {
	return text.split('\n').filter((line) => line.trim() !== '')
}

/** The `lot.json` of a package root, parsed; undefined when absent. */
function declarationOf(root: string): Record<string, unknown> | undefined {
	const path = join(root, LOT_FILE)
	return existsSync(path)
		? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>)
		: undefined
}

/** The lines of the lot store's `revisions.jsonl`, parsed; none when absent. */
function revisionLinesOf(lotFolder: string): Array<Record<string, unknown>> {
	const path = join(lotFolder, REVISIONS_FILE)
	if (!existsSync(path)) return []
	return linesOf(readFileSync(path, 'utf8')).map(
		(line) => JSON.parse(line) as Record<string, unknown>,
	)
}

/** The time of the lot's last `station.start` of `station`. */
function startAtOf(params: { lot: RebuiltLot; station: string }): string | undefined {
	const { events } = readEvents({ file: join(params.lot.lotFolder, STORE_FILES.events) })
	return events
		.filter((event) => event.kind === 'station.start' && event.station === params.station)
		.map((event) => String(event.at))
		.at(-1)
}

/** The refusal of a verb run while `running` (a station's name, or `none`) is the lot's running station. */
function notTheTestStation(params: { lot: string; running: string }): string {
	return `lot revised: the running station of ${params.lot} is ${params.running}; tests are revised by the test station: lot station ${params.lot} start test-writer --step <n>, then lot revised`
}

/** The lot as the walk's records name it: its name, its folder and events file, its worktree. */
function walkLotOf(lot: RebuiltLot): {
	name: string
	lotFolder: string
	eventsFile: string
	worktree: string
} {
	return {
		name: nameOf(lot),
		lotFolder: lot.lotFolder,
		eventsFile: join(lot.lotFolder, STORE_FILES.events),
		worktree: lot.worktree,
	}
}

describe('lot revised and the running station (A2)', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it.each([
		{ row: 'no station ever started', verbs: [] as string[][], running: 'none' },
		{
			row: 'an implementer station running',
			walk: (lot: RebuiltLot) =>
				recordWalkUpTo({ lot: walkLotOf(lot), station: 'implementer', step: 1 }),
			verbs: [['station', 'start', 'implementer', '--step', '1']],
			running: 'implementer',
		},
		{
			row: 'a fixer station running',
			walk: (lot: RebuiltLot) => recordWalkUpToSnapshot({ lot: walkLotOf(lot), round: 1 }),
			// a fixer runs on a round (A4): the round-1 snapshot, its reviewer asking a fix, then the fixer of round 1
			verbs: [
				['snapshot', '--round', '1'],
				['station', 'start', 'reviewer', '--round', '1'],
				['station', 'end', 'reviewer', '--run', RUN_TOKEN, '--verdict', 'fix-then-repass'],
				['station', 'start', 'fixer', '--round', '1'],
			],
			running: 'fixer',
		},
	])('$row → exit 2 naming the running station, no lot.json entry, no store line', async (row) => {
		const lot = await lotWithCase()
		// the walk's records before the stations the row starts (a station starts only as the walk's next)
		row.walk?.(lot)
		// each `[verb, ...words]` run as `lot <verb> <lot> <words>`, one minute apart from now: after the walk's
		// records, which follow the events the lot's start wrote
		const setupStart = Date.now()
		const setupExits = row.verbs.map(function runSetupVerb([verb, ...given], index) {
			const now = new Date(setupStart + index * 60_000)
			const words = withRunTokenIn({ lotFolder: lot.lotFolder, words: given })
			const judged = verb === 'station' ? judgingCallOf({ words }) : undefined
			if (judged !== undefined)
				return lotStation({
					cwd: lot.worktree,
					argv: [nameOf(lot), ...judged.words],
					now,
					runner: judged.runner,
				}).exitCode
			return runLot({ cwd: lot.worktree, argv: [verb, nameOf(lot), ...words], now }).exitCode
		})

		const result = await revised({ cwd: lot.worktree, words: [CASE, REASON] })

		expect({
			setupExits,
			exitCode: result.exitCode,
			refusal: linesOf(result.output).includes(
				notTheTestStation({ lot: nameOf(lot), running: row.running }),
			),
			declaration: declarationOf(lot.worktree),
			store: revisionLinesOf(lot.lotFolder),
		}).toEqual({
			setupExits: row.verbs.map(() => 0),
			exitCode: 2,
			refusal: true,
			declaration: undefined,
			store: [],
		})
	})

	it('a test-writer station running → exit 0, the lot.json entry written, one store line with the station start', async () => {
		const lot = await lotWithCase()
		const started = stationVerb({
			lot,
			words: ['start', 'test-writer', '--step', '1'],
			now: STATION_START,
		})
		const start = startAtOf({ lot, station: 'test-writer' })

		const result = await revised({ cwd: lot.worktree, words: [CASE, REASON] })

		expect({
			started: started.exitCode,
			start,
			exitCode: result.exitCode,
			declaration: declarationOf(lot.worktree),
			store: revisionLinesOf(lot.lotFolder),
		}).toEqual({
			started: 0,
			start: STATION_START.toISOString(),
			exitCode: 0,
			declaration: { revised: [{ case: CASE, reason: REASON }] },
			store: [
				expect.objectContaining({
					entry: CASE,
					reason: REASON,
					at: REVISED_AT.toISOString(),
					station: { start },
				}),
			],
		})
	})

	it('the test-writer station ended → exit 2: no station runs, nothing written', async () => {
		const lot = await lotWithCase()
		const started = stationVerb({
			lot,
			words: ['start', 'test-writer', '--step', '1'],
			now: STATION_START,
		})
		const run = /--run (\S+)/.exec(started.output)?.[1] ?? 'no-run'
		stationVerb({ lot, words: ['end', 'test-writer', '--run', run], now: STATION_END })

		const result = await revised({ cwd: lot.worktree, words: [CASE, REASON], now: AFTER_END })

		expect({
			exitCode: result.exitCode,
			refusal: linesOf(result.output).includes(
				notTheTestStation({ lot: nameOf(lot), running: 'none' }),
			),
			declaration: declarationOf(lot.worktree),
			store: revisionLinesOf(lot.lotFolder),
		}).toEqual({ exitCode: 2, refusal: true, declaration: undefined, store: [] })
	})

	it('--remove while a test-writer station runs → the entry dropped, a removed line appended after the revision line', async () => {
		const lot = await lotWithCase()
		stationVerb({ lot, words: ['start', 'test-writer', '--step', '1'], now: STATION_START })
		await revised({ cwd: lot.worktree, words: [CASE, REASON] })

		const result = await revised({ cwd: lot.worktree, words: ['--remove', CASE] })

		const store = revisionLinesOf(lot.lotFolder)

		expect({
			exitCode: result.exitCode,
			revised: declarationOf(lot.worktree)?.revised,
			store,
		}).toEqual({
			exitCode: 0,
			revised: undefined,
			store: [
				expect.objectContaining({ entry: CASE, reason: REASON, station: expect.any(Object) }),
				expect.objectContaining({ kind: 'removed', entry: CASE, at: REVISED_AT.toISOString() }),
			],
		})
	})

	it('--remove with no station running → exit 2 naming lot station start, the entry kept, no store line', async () => {
		const lot = await lotWithCase()
		writeFiles({
			root: lot.worktree,
			files: { [LOT_FILE]: JSON.stringify({ revised: [{ case: CASE, reason: REASON }] }) },
		})

		const result = await revised({ cwd: lot.worktree, words: ['--remove', CASE] })

		expect({
			exitCode: result.exitCode,
			refusal: linesOf(result.output).includes(
				notTheTestStation({ lot: nameOf(lot), running: 'none' }),
			),
			revised: declarationOf(lot.worktree)?.revised,
			store: revisionLinesOf(lot.lotFolder),
		}).toEqual({
			exitCode: 2,
			refusal: true,
			revised: [{ case: CASE, reason: REASON }],
			store: [],
		})
	})

	it("a review throwaway of the lot, a test-writer station running → exit 2 naming the lot's worktree, nothing written", async () => {
		const lot = await lotWithCase()
		stationVerb({ lot, words: ['start', 'test-writer', '--step', '1'], now: STATION_START })
		const throwaway = reviewThrowawayOf({ lot, files: { [PRODUCTION]: DONE, [FILE]: TEST } })

		const result = await revised({ cwd: throwaway, words: [CASE, REASON] })

		expect({
			exitCode: result.exitCode,
			refusal: linesOf(result.output).includes(
				`lot revised changes a lot's tests: run it in the lot's worktree ${lot.worktree}`,
			),
			declaration: declarationOf(throwaway),
			store: revisionLinesOf(lot.lotFolder),
		}).toEqual({ exitCode: 2, refusal: true, declaration: undefined, store: [] })
	})

	it('a package of no lot → exit 2 "run it in a lot worktree", no lot.json written', async () => {
		const root = createVitestPackage({ files: { [PRODUCTION]: DONE, [FILE]: TEST } })

		const result = await revised({ cwd: root, words: [CASE, REASON] })

		expect({
			exitCode: result.exitCode,
			refusal: linesOf(result.output).includes(
				"lot revised changes a lot's tests: run it in a lot worktree",
			),
			declaration: declarationOf(root),
		}).toEqual({ exitCode: 2, refusal: true, declaration: undefined })
	})

	it('a simulated lot (no stations), run in the worktree its identity names → exit 2, nothing written', async () => {
		const lot = createStationLot({ simulated: true, repositoryIsWorktree: true })
		writeFiles({
			root: lot.worktree,
			files: { 'package.json': '{ "name": "demo", "type": "module" }\n' },
		})

		const result = await revised({ cwd: lot.worktree, words: [CASE, REASON] })

		expect({
			exitCode: result.exitCode,
			refusal: linesOf(result.output).includes(
				`lot revised changes a lot's tests: run it in the lot's worktree ${lot.worktree}`,
			),
			declaration: declarationOf(lot.worktree),
			store: revisionLinesOf(lot.lotFolder),
		}).toEqual({ exitCode: 2, refusal: true, declaration: undefined, store: [] })
	})
})
