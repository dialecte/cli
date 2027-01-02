/**
 * `tdd red` when the comparison with what the last edit station handed over cannot be made: the red is taken, and a
 * `!` line says why and what closes it.
 */
import { appendFileSync, chmodSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { looseObjectOf } from '../../test/lot-station-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { ADD, FAILING_TEST, REORDERED_ADD, TEST_FILE } from '../../test/tdd-drift-lot.constants.ts'
import * as drift from '../../test/tdd-drift-lot.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ONE = 'export const one = 1\n'
const UNHELD_TREE = `${'0'.repeat(39)}1`

const UNCHECKED_LINE =
	'! tdd red: not checked: whether production changed after the last edit station ended: {mark}; each red of this run records it; the end of the next edit station that changes a file closes it, and a red taken after that end is checked'

/** The `!` line of a red not checked for `reason`, with the lot base at the end compared with and now. */
function uncheckedLineOf(params: { reason: string; before: string; now: string }): string {
	const { reason, before, now } = params
	return UNCHECKED_LINE.replace(
		'{mark}',
		`${reason} (lot base at that end: ${before}, now: ${now})`,
	)
}

/** A station run of the test-writer that changes its test file, a rebase inside it when `inside` says so. */
async function writerRun(params: {
	made: { root: string; lot: StationLot }
	inside?: () => void
}): Promise<void> {
	const { made, inside = () => undefined } = params
	await drift.runStation({
		...made,
		station: 'test-writer',
		change: () => {
			inside()
			drift.put({ root: made.root, file: TEST_FILE, content: `${FAILING_TEST}// again\n` })
		},
	})
}

/** The same run with a rebase between its start and its end. */
async function rebasedWriterRun(made: { root: string; lot: StationLot }): Promise<void> {
	await writerRun({ made, inside: () => drift.rebaseOnMovedBase({ root: made.root }) })
}

/** A lot no station ran in, its failing test written. */
function untouchedLot(): { root: string; lot: StationLot } {
	const made = drift.createDriftLot()
	drift.put({ root: made.root, file: TEST_FILE, content: FAILING_TEST })
	return made
}

function headTreeOf(root: string): string {
	return git({ root, args: ['rev-parse', 'HEAD^{tree}'] }).trim()
}

const NOT_CHECKED = [
	{
		title: 'another lot base',
		arrange: async () => {
			const made = await drift.writerEndedLot()
			const before = drift.shortMainOf(made.root)
			const { run } = drift.lastEndOf(made.lot)
			drift.rebaseOnMovedBase({ root: made.root })
			return {
				root: made.root,
				reason: `the lot base changed since the end of run ${run}`,
				before,
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'another lot base, an empty edit station since',
		arrange: async () => {
			const made = await drift.writerEndedLot()
			const before = drift.shortMainOf(made.root)
			const { run } = drift.lastEndOf(made.lot)
			drift.rebaseOnMovedBase({ root: made.root })
			await drift.runStation({ ...made, station: 'test-writer' })
			return {
				root: made.root,
				reason: `the lot base changed since the end of run ${run}`,
				before,
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'an empty edit station with a moved base is empty first',
		arrange: async () => {
			const made = await drift.writerEndedLot()
			const before = drift.shortMainOf(made.root)
			const { run } = drift.lastEndOf(made.lot)
			const station = { ...made, run: 'rebased' }
			drift.recordRaw({
				...station,
				kind: 'station.start',
				fields: { lotBase: drift.mainOf(made.root) },
			})
			drift.rebaseOnMovedBase({ root: made.root, files: { '.dialecte/main.json': '{}\n' } })
			drift.recordRaw({
				...station,
				kind: 'station.end',
				fields: { lotBase: drift.mainOf(made.root) },
			})
			return {
				root: made.root,
				reason: `the lot base changed since the end of run ${run}`,
				before,
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'a rebase inside the last edit station, an older end before it',
		arrange: async () => {
			const made = await drift.writerEndedLot()
			const before = drift.shortMainOf(made.root)
			await rebasedWriterRun(made)
			const { run } = drift.lastEndOf(made.lot)
			return {
				root: made.root,
				reason: `the lot base changed during run ${run}, or its start or its end recorded none`,
				before,
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'a rebase inside the only edit station',
		arrange: async () => {
			const made = drift.createDriftLot()
			await rebasedWriterRun(made)
			const { run } = drift.lastEndOf(made.lot)
			return {
				root: made.root,
				reason: `the lot base changed during run ${run}, or its start or its end recorded none`,
				before: 'not recorded',
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: "no base readable at the station's start alone",
		arrange: async () => {
			const made = drift.createDriftLot()
			const stack = join(made.lot.lotFolder, 'stack.json')
			writeFileSync(stack, '{ torn')
			await drift.startStation({ ...made, station: 'test-writer' })
			rmSync(stack)
			drift.put({ root: made.root, file: TEST_FILE, content: FAILING_TEST })
			await drift.endStation({ ...made, station: 'test-writer' })
			const { run } = drift.lastEndOf(made.lot)
			return {
				root: made.root,
				reason: `the lot base changed during run ${run}, or its start or its end recorded none`,
				before: 'not recorded',
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: "a base recorded at the station's start and not at its end",
		arrange: async () => {
			const made = untouchedLot()
			const start = { lotBase: drift.mainOf(made.root), stateTree: headTreeOf(made.root) }
			drift.recordRaw({ ...made, kind: 'station.start', run: 'half', fields: start })
			drift.recordRaw({ ...made, kind: 'station.end', run: 'half' })
			return {
				root: made.root,
				reason: 'the lot base changed during run half, or its start or its end recorded none',
				before: 'not recorded',
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'an end that recorded no lot base, as an older cli wrote it',
		arrange: async () => {
			const made = untouchedLot()
			const start = {
				stateTree: git({ root: made.root, args: ['rev-parse', 'HEAD^{tree}'] }).trim(),
			}
			drift.recordRaw({ ...made, kind: 'station.start', run: 'older', fields: start })
			drift.recordRaw({ ...made, kind: 'station.end', run: 'older' })
			return {
				root: made.root,
				reason: 'the end of run older recorded no lot base',
				before: 'not recorded',
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'an end that recorded no tree',
		arrange: async () => {
			const made = untouchedLot()
			const fields = { lotBase: drift.mainOf(made.root), at: '2026-12-01T10:00:00.000Z' }
			drift.recordRaw({ ...made, kind: 'station.start', run: 'older', fields })
			drift.recordRaw({
				...made,
				kind: 'station.end',
				run: 'older',
				fields: { ...fields, stateTree: undefined, stateHash: undefined },
			})
			return {
				root: made.root,
				reason: 'the end of run older (2026-12-01T10:00:00.000Z) recorded no tree',
				before: drift.shortMainOf(made.root),
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'a tree git does not hold',
		arrange: async () => {
			const made = untouchedLot()
			const fields = { lotBase: drift.mainOf(made.root), at: '2026-12-01T10:00:00.000Z' }
			drift.recordRaw({ ...made, kind: 'station.start', run: 'older', fields })
			drift.recordRaw({
				...made,
				kind: 'station.end',
				run: 'older',
				fields: { ...fields, stateTree: UNHELD_TREE },
			})
			return {
				root: made.root,
				reason: 'git no longer holds the tree of the end of run older (2026-12-01T10:00:00.000Z)',
				before: drift.shortMainOf(made.root),
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'a damaged events line, nothing changed',
		arrange: async () => {
			const made = await drift.writerEndedLot()
			appendFileSync(made.lot.eventsFile, 'not json\n')
			return {
				root: made.root,
				reason: '1 line(s) of events.jsonl cannot be read, one of them may be the last end',
				before: drift.shortMainOf(made.root),
				now: drift.shortMainOf(made.root),
			}
		},
	},
	{
		title: 'a damaged events line and no edit end',
		arrange: async () => {
			const made = untouchedLot()
			appendFileSync(made.lot.eventsFile, 'not json\n')
			return {
				root: made.root,
				reason: '1 line(s) of events.jsonl cannot be read, one of them may be the last end',
				before: 'not recorded',
				now: drift.shortMainOf(made.root),
			}
		},
	},
]

/** The failing case beside one that passes already: `tdd red` refuses the second. */
const RED_AND_PASSING = `${FAILING_TEST}it('one plus one → two', () => { expect(add(1, 1)).toBe(2) })\n`

/** The kind of each receipt and why its red was not checked. */
function marksOf(root: string) {
	return drift.receiptsOf(root).map(({ kind, driftUnchecked }) => ({ kind, driftUnchecked }))
}

describe('tdd red: not checked', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(NOT_CHECKED)('$title → taken, said not checked', async ({ arrange }) => {
		const { root, reason, before, now } = await arrange()

		const answer = await drift.redIn({ root })

		expect(drift.driftAnswerOf(answer)).toEqual({
			exitCode: 0,
			files: [],
			marked: [uncheckedLineOf({ reason, before, now })],
		})
	})

	it('a lot base that cannot be read now → taken under --base, said not checked', async () => {
		const made = await drift.writerEndedLot()
		const before = drift.shortMainOf(made.root)
		drift.loseBaseBranch(made.root)

		const answer = await drift.redIn({ root: made.root, words: ['--base', 'main'] })

		expect(drift.driftAnswerOf(answer)).toEqual({
			exitCode: 0,
			files: [],
			marked: [
				uncheckedLineOf({ reason: 'the lot base cannot be read now', before, now: 'not read' }),
			],
		})
	})

	it('a read that fails → taken, said not checked with its first line', async () => {
		const made = await drift.writerEndedLot({ files: { 'src/deep/kept.ts': ONE } })
		// a source the anchor's tree alone holds: its folder is an object of its own
		rmSync(join(made.root, 'src/deep/kept.ts'))
		await drift.runStation({
			...made,
			station: 'test-writer',
			change: () =>
				drift.put({
					root: made.root,
					file: 'src/deep/only.ts',
					content: "export type Only = 'only'\n",
				}),
		})
		const { tree } = drift.lastEndOf(made.lot)
		rmSync(join(made.root, 'src/deep/only.ts'))
		chmodSync(looseObjectOf({ root: made.root, revision: `${tree}:src/deep` }), 0)

		const answer = await drift.redIn({ root: made.root })

		const main = drift.shortMainOf(made.root)
		const line = uncheckedLineOf({ reason: 'a read failed: {problem}', before: main, now: main })
		const [head, tail] = line
			.split('{problem}')
			.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
		expect(drift.driftAnswerOf(answer)).toEqual({
			exitCode: 0,
			files: [],
			marked: [expect.stringMatching(new RegExp(`^${head}.+${tail}$`))],
		})
	})

	it('the edit station after a rebase closes it: taken, then a change refused', async () => {
		const made = await drift.writerEndedLot()
		await rebasedWriterRun(made)
		await writerRun({
			made,
			inside: () => drift.put({ root: made.root, file: 'test/helper.ts', content: ONE }),
		})

		const closed = await drift.redIn({ root: made.root })
		drift.put({ root: made.root, file: 'src/add.ts', content: REORDERED_ADD })
		const changed = await drift.redIn({ root: made.root })

		expect([drift.driftAnswerOf(closed), drift.driftAnswerOf(changed)]).toEqual([
			{ exitCode: 0, files: [], marked: [] },
			{ exitCode: 2, files: ['  production: src/add.ts'], marked: [] },
		])
	})

	it('each red of the run holds why, with both lot bases; its refusal and the green do not', async () => {
		const made = drift.createDriftLot()
		await drift.runStation({
			...made,
			station: 'test-writer',
			change: () => drift.put({ root: made.root, file: TEST_FILE, content: RED_AND_PASSING }),
		})
		const before = drift.shortMainOf(made.root)
		const { run } = drift.lastEndOf(made.lot)
		drift.rebaseOnMovedBase({ root: made.root })
		const now = drift.shortMainOf(made.root)

		await drift.redIn({ root: made.root })
		drift.put({
			root: made.root,
			file: 'src/add.ts',
			content: ADD.replace('right\n', 'right + 1\n'),
		})
		await runTdd({ cwd: made.root, argv: ['green'], now: () => new Date() })

		const mark = `the lot base changed since the end of run ${run} (lot base at that end: ${before}, now: ${now})`
		expect(marksOf(made.root)).toEqual([
			{ kind: 'red', driftUnchecked: mark },
			{ kind: 'refused', driftUnchecked: undefined },
			{ kind: 'green', driftUnchecked: undefined },
			{ kind: 'refused', driftUnchecked: undefined },
		])
	})

	it('a red taken checked holds no mark', async () => {
		const made = await drift.redTakenLot()

		expect(marksOf(made.root)).toEqual([{ kind: 'red', driftUnchecked: undefined }])
	})
})
