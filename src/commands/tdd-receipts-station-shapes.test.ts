/**
 * The receipts of a case stay read by its text alone (STP-1 R-1, R-2, R-4): on a lot holding a counted red, `tdd status
 * --json` and the `tdd green` verdict of the case are identical before and after each station shape (an implementer
 * start and empty end, a test review or a review ending `approve`, a fixer end, a reopen start, an end with a non-zero
 * exit), and no station verb appends to the lot store's `retirements.jsonl`.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import {
	recordWalkUpTo,
	recordWalkUpToSnapshot,
	withRunTokenIn,
} from '../../test/lot-station-workspace.ts'
import { eventOf } from '../../test/report-events.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { computeStateTree } from '../lib/gate-records/state-hash.ts'
import { RETIREMENTS_FILE } from '../lib/store/retirements.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const FILE = 'src/add.test.ts'
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')

/** The lot's walk, as the walk's recorder takes it. */
function walkLotOf(lot: RebuiltLot) {
	return {
		name: basename(lot.lotFolder),
		lotFolder: lot.lotFolder,
		eventsFile: join(lot.lotFolder, STORE_FILES.events),
		worktree: lot.worktree,
	}
}

/** One verb after `lot`, its words as `lot <verb> <lot> <words>`, a minute after the one before: its exit code. */
function verbOf(params: { lot: RebuiltLot; clock: { next: number }; words: string[] }): number {
	const [verb, ...words] = params.words
	params.clock.next += 60_000
	return runLot({
		cwd: params.lot.worktree,
		argv: [
			verb,
			basename(params.lot.lotFolder),
			...withRunTokenIn({ lotFolder: params.lot.lotFolder, words }),
		],
		now: new Date(params.clock.next),
	}).exitCode
}

/** What a station shape is: the walk it follows, then the verbs it runs (each an `lot` argv after the lot's name). */
type Shape = {
	title: string
	walk: (lot: RebuiltLot) => void
	verbs: string[][]
	/** Station events the verbs add. */
	stationEvents: number
	/** Records the shape writes raw (a reopen start needs a landed lot: its event is appended as the verb writes it). */
	raw: (lot: RebuiltLot) => void
	/** Station events the raw records add. */
	rawEvents: number
}

/** A shape that writes nothing raw. */
function writesNothing(): void {}

function implementerWalk(lot: RebuiltLot) {
	return recordWalkUpTo({ lot: walkLotOf(lot), station: 'implementer', step: 1 })
}
function roundWalk(lot: RebuiltLot) {
	return recordWalkUpToSnapshot({ lot: walkLotOf(lot), round: 1 })
}

function stationEventsOf(lot: RebuiltLot) {
	return readEvents({ file: join(lot.lotFolder, STORE_FILES.events) }).events.filter((event) =>
		event.kind.startsWith('station.'),
	).length
}

const SHAPES: Shape[] = [
	{
		title:
			'R-1: an implementer start and end exit 0, no file changed → status and verdict identical',
		walk: implementerWalk,
		verbs: [
			['station', 'start', 'implementer', '--step', '1'],
			['station', 'end', 'implementer', '--run', RUN_TOKEN, '--exit', '0'],
		],
		stationEvents: 2,
		raw: writesNothing,
		rawEvents: 0,
	},
	{
		title: 'R-2: a test-reviewer end approve → status and verdict identical',
		walk: (lot) => recordWalkUpTo({ lot: walkLotOf(lot), station: 'test-reviewer', step: 1 }),
		verbs: [
			['station', 'start', 'test-reviewer', '--step', '1'],
			['station', 'end', 'test-reviewer', '--run', RUN_TOKEN, '--verdict', 'approve'],
		],
		stationEvents: 2,
		raw: writesNothing,
		rawEvents: 0,
	},
	{
		title: 'R-2: a reviewer end approve → status and verdict identical',
		walk: roundWalk,
		verbs: [
			['snapshot', '--round', '1'],
			['station', 'start', 'reviewer', '--round', '1'],
			['station', 'end', 'reviewer', '--run', RUN_TOKEN, '--verdict', 'approve'],
		],
		stationEvents: 2,
		raw: writesNothing,
		rawEvents: 0,
	},
	{
		title: 'R-2: a fixer end → status and verdict identical',
		walk: roundWalk,
		verbs: [
			['snapshot', '--round', '1'],
			['station', 'start', 'reviewer', '--round', '1'],
			['station', 'end', 'reviewer', '--run', RUN_TOKEN, '--verdict', 'fix-then-repass'],
			['station', 'start', 'fixer', '--round', '1'],
			['station', 'end', 'fixer', '--run', RUN_TOKEN, '--verdict', 'fixed'],
		],
		stationEvents: 4,
		raw: writesNothing,
		rawEvents: 0,
	},
	{
		title: 'R-2: an implementer end with a non-zero exit → status and verdict identical',
		walk: implementerWalk,
		verbs: [
			['station', 'start', 'implementer', '--step', '1'],
			['station', 'end', 'implementer', '--run', RUN_TOKEN, '--exit', '1'],
		],
		stationEvents: 2,
		raw: writesNothing,
		rawEvents: 0,
	},
	{
		title: 'R-2: a reopen start of the implementer → status and verdict identical',
		walk: implementerWalk,
		verbs: [],
		stationEvents: 0,
		rawEvents: 1,
		raw: (lot) =>
			appendFileSync(
				join(lot.lotFolder, STORE_FILES.events),
				`${JSON.stringify(
					eventOf({
						id: 'ev-reopen-start',
						at: '2026-12-24T11:00:00.000Z',
						kind: 'station.start',
						lot: basename(lot.lotFolder),
						run: 'reopen-1',
						station: 'implementer',
						step: 1,
						stateTree: computeStateTree(lot.worktree),
						reopen: 'a failing check on the landed head',
					}),
				)}\n`,
			),
	},
]

/** The lot's `retirements.jsonl` text; undefined when the store holds none. */
function retirementsOf(lot: RebuiltLot): string | undefined {
	const path = join(lot.lotFolder, RETIREMENTS_FILE)
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

describe(
	'a station shape leaves the receipts of a counted case as they were',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		// whole titles, written out: a `$title` template is cut by vitest (CID-1)
		for (const shape of SHAPES)
			it(shape.title, async () => {
				const lot = await rebuiltLot({
					committed: { 'src/add.ts': STUB },
					source: { canned: true },
					rebuilt: { [FILE]: TEST_TEXT },
					from: false,
				})
				// the red is the test-writer's own: a step event before any station reads as a lot with no station recorded
				const earlier = { next: Date.parse('2026-12-24T07:00:00.000Z') }
				const writer = verbOf({
					lot,
					clock: earlier,
					words: ['station', 'start', 'test-writer', '--step', '1'],
				})
				await tddIn({ cwd: lot.worktree, argv: ['red'] })
				const ended = verbOf({
					lot,
					clock: earlier,
					words: ['station', 'end', 'test-writer', '--run', RUN_TOKEN],
				})
				const greenBefore = await tddIn({ cwd: lot.worktree, argv: ['green'] })
				const statusBefore = await tddIn({ cwd: lot.worktree, argv: ['status', '--json'] })
				// the walk's records after the runs: its claim check is then the walk's own, not this verdict's
				shape.walk(lot)
				const retirementsBefore = retirementsOf(lot)

				const clock = { next: Date.parse('2026-12-24T09:00:00.000Z') }
				const eventsBefore = stationEventsOf(lot)
				const exits = shape.verbs.map((words) => verbOf({ lot, clock, words }))
				shape.raw(lot)
				const statusAfter = await tddIn({ cwd: lot.worktree, argv: ['status', '--json'] })
				const greenAfter = await tddIn({ cwd: lot.worktree, argv: ['green'] })

				expect({
					setup: [writer, ended],
					exits,
					added: stationEventsOf(lot) - eventsBefore,
					status: statusAfter.output,
					green: greenAfter.output,
					greenExit: greenAfter.exitCode,
					retirements: retirementsOf(lot),
				}).toEqual({
					setup: [0, 0],
					exits: shape.verbs.map(() => 0),
					added: shape.stationEvents + shape.rawEvents,
					status: statusBefore.output,
					green: greenBefore.output,
					greenExit: greenBefore.exitCode,
					retirements: retirementsBefore,
				})
				// the proof is counted: the verdict never reads a missing red
				expect(greenBefore.output).not.toContain('no red receipt')
				expect(retirementsBefore).toBeUndefined()
			})
	},
)
