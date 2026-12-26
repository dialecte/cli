/**
 * `lot station start` when the comparison with the last end cannot be made: the start goes on with one `!` line saying
 * what was not checked and why, and the start event records the reason. No request sets that reason.
 */
import { appendFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { stripEndFields } from '../../test/frozen-edit-lot.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import {
	eventsOf,
	looseObjectOf,
	recordWalkUpTo,
	station,
} from '../../test/lot-station-workspace.ts'
import { reopenableLot, startIn } from '../../test/reopen-lot.ts'
import { recordsOf, reopenWords } from '../../test/reopen-station.ts'
import { eventOf } from '../../test/report-events.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { stampLastEndTree } from '../../test/station-end-tree.ts'
import { STATION_TREE_ANCHOR_STATION } from '../../test/station-tree-lot.constants.ts'
import {
	createStationTreeLot,
	overwrite,
	rawEndLines,
	recordAnchorEnd,
	recordTestWriterEnd,
	refusalLines,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOT_CHECKED =
	'! lot station: not checked: whether test code or production changed after the last end, outside any station: '

const IMPLEMENTER_START = ['start', 'implementer', '--step', '1']

function changeA(lot: StationLot, value: number): void {
	overwrite({ lot, file: 'src/a.ts', text: `export const a = ${value}\n` })
}

/** A lot whose last end, a test review's, holds a tree of its own (`src/a.ts` changed before it). */
function anchoredLot(): StationLot {
	const lot = createStationTreeLot()
	recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	changeA(lot, 2)
	recordAnchorEnd({ lot })
	return lot
}

/** The tree the lot's last end recorded. */
function endTreeOf(lot: StationLot): string {
	return String(rawEndLines({ lot }).at(-1)?.stateTree)
}

/** `anchoredLot` with `src/a.ts` changed again after the end, then the end's tree lost by `lose`. */
function lostTreeLot(lose: (lot: StationLot) => void): StationLot {
	const lot = anchoredLot()
	changeA(lot, 3)
	lose(lot)
	return lot
}

function noTreeReason(lot: StationLot): string {
	const end = rawEndLines({ lot }).at(-1)
	return `the end of run ${end?.run} (${end?.at}) recorded no tree`
}

function treeGoneReason(lot: StationLot): string {
	const end = rawEndLines({ lot }).at(-1)
	return `git no longer holds the tree of the end of run ${end?.run} (${end?.at})`
}

function removeEndTree(lot: StationLot): void {
	rmSync(looseObjectOf({ root: lot.worktree, revision: endTreeOf(lot) }))
}

/** The reason the lot's last event records, when it is a start. */
function recordedBy(lot: StationLot): { kind: unknown; unchecked: unknown } {
	const event = eventsOf(lot).at(-1) as unknown as { kind?: unknown; unchecked?: unknown }
	return { kind: event.kind, unchecked: event.unchecked }
}

/** What the start answers; a throw is an answer too, so a row shows it beside what was expected. */
function answerTo(lot: StationLot, words: string[]): { exitCode: number; output: string } {
	try {
		const { exitCode, output } = station(lot, words)
		return { exitCode, output }
	} catch (error) {
		return { exitCode: 1, output: `thrown: ${(error as Error).message}` }
	}
}

type Row = {
	name: string
	given: () => StationLot
	start: string[]
	reason: (lot: StationLot) => string
}

const rows: Row[] = [
	{
		name: 'the last end recorded no tree, implementer start',
		given: () => lostTreeLot((lot) => stripEndFields({ lot, fields: ['stateTree'] })),
		start: IMPLEMENTER_START,
		reason: noTreeReason,
	},
	{
		name: 'the recorded tree is no object id, implementer start',
		given: () => lostTreeLot((lot) => stampLastEndTree({ lot, tree: 'not-a-tree' })),
		start: IMPLEMENTER_START,
		reason: treeGoneReason,
	},
	{
		name: 'the root object of the end tree is removed, implementer start',
		given: () => lostTreeLot(removeEndTree),
		start: IMPLEMENTER_START,
		reason: treeGoneReason,
	},
	{
		name: 'a subtree object of the end tree is removed, implementer start',
		given: () =>
			lostTreeLot((lot) =>
				rmSync(looseObjectOf({ root: lot.worktree, revision: `${endTreeOf(lot)}:src` })),
			),
		start: IMPLEMENTER_START,
		reason: treeGoneReason,
	},
	{
		name: 'a damaged line in events.jsonl and nothing changed, implementer start',
		given: () => {
			const lot = anchoredLot()
			appendFileSync(lot.eventsFile, 'not an event\n')
			return lot
		},
		start: IMPLEMENTER_START,
		reason: () => '1 line(s) of events.jsonl cannot be read, one of them may be the last end',
	},
	{
		name: 'a damaged line in events.jsonl and no end, test-writer start',
		given: () => {
			const lot = createStationTreeLot()
			appendFileSync(lot.eventsFile, 'not an event\n')
			return lot
		},
		start: ['start', 'test-writer', '--step', '1'],
		reason: () => '1 line(s) of events.jsonl cannot be read, one of them may be the last end',
	},
	{
		name: 'the end tree is removed, a review station starts (test-reviewer)',
		given: () => {
			const lot = createStationTreeLot()
			changeA(lot, 2)
			recordTestWriterEnd({ lot })
			changeA(lot, 3)
			removeEndTree(lot)
			return lot
		},
		start: ['start', 'test-reviewer', '--step', '1'],
		reason: treeGoneReason,
	},
]

describe(
	'lot station start: the comparison with the last end cannot be made',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(rows)('$name -> started, one `!` line last, the reason recorded', (row) => {
			const lot = row.given()
			const reason = row.reason(lot)

			const answered = answerTo(lot, row.start)

			const lines = answered.output.split('\n')
			expect({
				exitCode: answered.exitCode,
				last: lines.at(-1),
				marked: lines.filter((line) => line.startsWith('!')),
				recorded: recordedBy(lot),
			}).toEqual({
				exitCode: 0,
				last: `${NOT_CHECKED}${reason}`,
				marked: [`${NOT_CHECKED}${reason}`],
				recorded: { kind: 'station.start', unchecked: reason },
			})
		})

		it('a damaged line in events.jsonl and src/a.ts changed after the end, implementer start -> refused, the file listed, no event', () => {
			const lot = anchoredLot()
			changeA(lot, 3)
			// read before the damaged line: the helper parses every line of the events
			const lines = refusalLines({
				lot,
				station: 'implementer',
				files: [{ kind: 'production', file: 'src/a.ts' }],
			})
			appendFileSync(lot.eventsFile, 'not an event\n')
			const before = eventsOf(lot).length

			const answered = answerTo(lot, IMPLEMENTER_START)

			expect({ answered, written: eventsOf(lot).length - before }).toEqual({
				answered: { exitCode: 2, output: lines.join('\n') },
				written: 0,
			})
		})

		it('the last end recorded no tree, the start repeated with the same --event -> already recorded, one event holding the reason', () => {
			const lot = lostTreeLot((each) => stripEndFields({ lot: each, fields: ['stateTree'] }))
			const reason = noTreeReason(lot)
			const words = [...IMPLEMENTER_START, '--event', 'lost-tree-start']
			const before = eventsOf(lot).length
			answerTo(lot, words)

			const repeated = answerTo(lot, words)

			expect({
				exitCode: repeated.exitCode,
				first: repeated.output.split('\n')[0],
				written: eventsOf(lot).length - before,
				recorded: recordedBy(lot),
			}).toEqual({
				exitCode: 0,
				first: expect.stringMatching(
					new RegExp(`^lot station: ${lot.name} implementer start: already recorded, run \\S+$`),
				),
				written: 1,
				recorded: { kind: 'station.start', unchecked: reason },
			})
		})

		it('the last end recorded no tree, --json -> exit 0, `unchecked` holds the reason', () => {
			const lot = lostTreeLot((each) => stripEndFields({ lot: each, fields: ['stateTree'] }))
			const reason = noTreeReason(lot)

			const answered = station(lot, [...IMPLEMENTER_START, '--json'])

			expect({
				exitCode: answered.exitCode,
				unchecked: (JSON.parse(answered.output) as { unchecked?: unknown }).unchecked,
			}).toEqual({ exitCode: 0, unchecked: reason })
		})

		it('the lot has no end, its first start -> no `!` line and no field', () => {
			const lot = createStationTreeLot()

			const answered = station(lot, ['start', 'test-writer', '--step', '1'])

			expect({
				exitCode: answered.exitCode,
				marked: answered.output.split('\n').filter((line) => line.startsWith('!')),
				recorded: recordedBy(lot),
			}).toEqual({
				exitCode: 0,
				marked: [],
				recorded: { kind: 'station.start', unchecked: undefined },
			})
		})

		it.each([
			['no JSON around a token', '{ "installed": token-s3cr3t }\n', 'JSON syntax error'],
			[
				'a comma missing before a token',
				'{"installed": [] "token": "s3cr3t"}\n',
				'JSON syntax error at position 17 (line 1 column 18)',
			],
		])(
			'src/a.ts changed after the end, the skills sync manifest %s, implementer start -> refused, the fault and its place named, the text never quoted',
			(_name, text, problem) => {
				const lot = anchoredLot()
				changeA(lot, 3)
				writeFiles({ root: lot.worktree, files: { '.claude/skills/.dialecte-skills.json': text } })
				const before = eventsOf(lot).length

				const answered = answerTo(lot, IMPLEMENTER_START)

				expect({ answered, written: eventsOf(lot).length - before }).toEqual({
					answered: {
						exitCode: 2,
						output: [
							`lot station: the implementer station of ${lot.name} cannot start: a read its checks need failed: ${problem}`,
							'route: repair what that line names, then run this start again',
						].join('\n'),
					},
					written: 0,
				})
			},
		)

		it('a --reopen start on a lot whose last end holds a tree git does not have -> reopened, the `!` line last, the reason recorded', () => {
			const lot = reopenableLot()
			const at = '2026-11-27T09:30:00.000Z'
			const end = eventOf({
				id: 'ev-reopen-end',
				at,
				kind: 'station.end',
				lot: LOT_NAME,
				run: 'ev-reopen-run',
				station: 'implementer',
				step: 1,
				stateTree: 'f'.repeat(40),
			})
			appendFileSync(join(lot.lotFolder, 'events.jsonl'), `${JSON.stringify(end)}\n`)
			const reason = `git no longer holds the tree of the end of run ev-reopen-run (${at})`

			const answered = startIn({ lot, words: reopenWords(), host: recordingHost().host })

			const written = recordsOf(lot).events.at(-1) as unknown as {
				run?: unknown
				unchecked?: unknown
			}
			expect({
				exitCode: answered.exitCode,
				output: answered.output,
				unchecked: written.unchecked,
			}).toEqual({
				exitCode: 0,
				output: [
					`lot station: ${LOT_NAME} test-writer started, run ${written.run}`,
					`lot station: ${LOT_NAME} reopened: change request #7, landed at ${lot.head.slice(0, 12)}, is superseded; the lot reads working until lot land lands it again (reopen review round 1)`,
					`next: dialecte lot station ${LOT_NAME} end test-writer --run ${written.run}`,
					`${NOT_CHECKED}${reason}`,
				].join('\n'),
				unchecked: reason,
			})
		})

		it('a --from file holding `unchecked` -> refused by name, exit 2, nothing written (a request never sets it)', () => {
			const lot = createStationTreeLot()
			const file = join(lot.workspace.workspace, 'start.json')
			writeFileSync(
				file,
				JSON.stringify({ phase: 'start', station: 'test-writer', step: 1, unchecked: 'nothing' }),
			)

			const answered = station(lot, ['--from', file])

			expect({
				exitCode: answered.exitCode,
				output: answered.output,
				written: eventsOf(lot).length,
			}).toEqual({
				exitCode: 2,
				output: expect.stringMatching(
					/^lot station: refused\nunchecked is [^\n]+not by a request$/,
				),
				written: 0,
			})
		})
	},
)
