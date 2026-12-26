/**
 * `lot station start` while an edit station (test-writer, implementer, fixer) is open: refused with exit 2 and
 * nothing written, the line naming the open run and the end that closes it; a station that is no edit station blocks
 * nothing; a repeated `--event` is answered, not refused; the committed-lot refusal comes first.
 */
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { stationAt } from '../../test/lot-report-workspace.ts'
import {
	caseEventsOf,
	commitStationLot,
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	station,
} from '../../test/lot-station-workspace.ts'
import { REOPEN_REASON, VERB_NOW } from '../../test/reopen-lot.constants.ts'
import { reopenHost, reopenableLot, startIn, writeReopen } from '../../test/reopen-lot.ts'
import { recordsOf, reopenWords, writeQuestion } from '../../test/reopen-station.ts'
import { judgingStation } from '../../test/runner-attestation.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The last start event of `name` in the lot's events: its run and its `at`, as written. */
function startOf(params: { lot: StationLot; name: string }): { run: string; at: string } {
	const starts = eventsOf(params.lot).filter(
		(event) =>
			event.kind === 'station.start' &&
			(event as unknown as Record<string, unknown>).station === params.name,
	)
	const last = starts[starts.length - 1] as unknown as { run: string; at: string }
	return { run: last.run, at: last.at }
}

/** The refusal line of `lot station start` while the `name` station of the lot is open. */
function startLine(params: {
	lot: StationLot
	name: string
	open: { run: string; at: string }
}): string {
	const { lot, name, open } = params
	return `lot station: the ${name} station of ${lot.name} is open (run ${open.run}, started ${open.at}): end it first: dialecte lot station ${lot.name} end ${name} --run ${open.run}`
}

/** A working lot with a one-step brief at effort medium. */
function lotWithBrief(): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	return lot
}

describe('lot station start while an edit station is open', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a test-writer start open, start test-reviewer -> exit 2 naming the end line, nothing written; after that end the same start is written', () => {
		const lot = createStationLot()
		station(lot, ['start', 'test-writer', '--step', '1'])
		const open = startOf({ lot, name: 'test-writer' })
		const count = caseEventsOf(lot).length

		const refused = judgingStation({ lot, words: ['start', 'test-reviewer', '--step', '1'] })
		const afterRefusal = caseEventsOf(lot).length
		const ended = station(lot, ['end', 'test-writer', '--run', open.run])
		// the red the walk asks for between the test-writer's end and the test-reviewer
		recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
		const written = judgingStation({ lot, words: ['start', 'test-reviewer', '--step', '1'] })

		expect({
			refused,
			countAfterRefusal: afterRefusal - count,
			ended: ended.exitCode,
			written: written.exitCode,
			writtenEvents: caseEventsOf(lot).length - afterRefusal - 1,
		}).toEqual({
			refused: {
				exitCode: 2,
				output: startLine({ lot, name: 'test-writer', open }),
			},
			countAfterRefusal: 0,
			ended: 0,
			written: 0,
			writtenEvents: 1,
		})
	})

	it('an implementer start open, start implementer again -> exit 2 naming the open run, nothing written', () => {
		const lot = createStationLot()
		recordWalkUpTo({ lot, station: 'implementer', step: 1 })
		station(lot, ['start', 'implementer', '--step', '1'])
		const open = startOf({ lot, name: 'implementer' })
		const count = eventsOf(lot).length

		const refused = station(lot, ['start', 'implementer', '--step', '1'])

		expect({ refused, written: eventsOf(lot).length - count }).toEqual({
			refused: {
				exitCode: 2,
				output: startLine({ lot, name: 'implementer', open }),
			},
			written: 0,
		})
	})

	it("a fixer start open after the first round asked a fix, start test-writer -> exit 2 naming the fixer's end line", () => {
		const lot = lotWithBrief()
		recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
		playMoves({
			lot,
			moves: [{ snapshot: 1 }, { station: 'reviewer', round: 1, verdict: 'fix-then-repass' }],
		})

		const fixer = stationAt({ lot, clock: '10:30', words: ['start', 'fixer', '--round', '1'] })
		const open = startOf({ lot, name: 'fixer' })
		const count = eventsOf(lot).length
		const refused = stationAt({
			lot,
			clock: '10:31',
			words: ['start', 'test-writer', '--step', '1'],
		})

		expect({ fixer: fixer.exitCode, refused, written: eventsOf(lot).length - count }).toEqual({
			fixer: 0,
			refused: {
				exitCode: 2,
				output: startLine({ lot, name: 'fixer', open }),
			},
			written: 0,
		})
	})

	it("a test-reviewer start open (no edit station), start implementer -> exit 2 naming the walk's running test-reviewer and its end line, nothing written (NXT-1 R20)", () => {
		const lot = createStationLot()
		recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
		const reviewer = judgingStation({ lot, words: ['start', 'test-reviewer', '--step', '1'] })
		const open = startOf({ lot, name: 'test-reviewer' })
		const count = eventsOf(lot).length

		const refused = station(lot, ['start', 'implementer', '--step', '1'])

		expect({
			reviewer: reviewer.exitCode,
			exitCode: refused.exitCode,
			namesNext: refused.output.startsWith(
				`lot station: refused: ${lot.name}'s next station is test-reviewer (step 1): test-reviewer running since ${open.at} (run ${open.run})`,
			),
			namesEnd: refused.output.includes(
				`dialecte lot station ${lot.name} end test-reviewer --run ${open.run}`,
			),
			written: eventsOf(lot).length - count,
		}).toEqual({ reviewer: 0, exitCode: 2, namesNext: true, namesEnd: true, written: 0 })
	})

	it('the open test-writer start repeated with its --event -> its first event answered, nothing new; another start -> exit 2', () => {
		const lot = createStationLot()
		const words = ['start', 'test-writer', '--step', '1', '--event', 'h-1', '--json']
		const first = station(lot, words)
		const open = startOf({ lot, name: 'test-writer' })
		const count = eventsOf(lot).length

		const again = station(lot, words)
		const afterRepeat = eventsOf(lot).length
		const other = station(lot, ['start', 'implementer', '--step', '1'])

		expect({
			first: { exitCode: first.exitCode, run: JSON.parse(first.output).run },
			again: {
				exitCode: again.exitCode,
				recorded: JSON.parse(again.output).recorded,
				run: JSON.parse(again.output).run,
			},
			newAfterRepeat: afterRepeat - count,
			other,
			newAfterOther: eventsOf(lot).length - afterRepeat,
		}).toEqual({
			first: { exitCode: 0, run: open.run },
			again: { exitCode: 0, recorded: 'already', run: open.run },
			newAfterRepeat: 0,
			other: {
				exitCode: 2,
				output: startLine({ lot, name: 'test-writer', open }),
			},
			newAfterOther: 0,
		})
	})

	it('a committed lot with an open implementer start, start test-writer -> exit 2, the committed line first, no open-station line', () => {
		const lot = createStationLot()
		station(lot, ['start', 'implementer', '--step', '1'])
		commitStationLot(lot)

		const refused = station(lot, ['start', 'test-writer', '--step', '1'])
		const lines = refused.output.split('\n')

		expect({
			exitCode: refused.exitCode,
			firstLineIsCommitted: lines[0].startsWith(
				`lot station: the lot ${lot.name} is committed: no station starts on it`,
			),
			anyOpenLine: lines.some((line) => line.includes(`station of ${lot.name} is open`)),
		}).toEqual({ exitCode: 2, firstLineIsCommitted: true, anyOpenLine: false })
	})
})

describe(
	'lot station end while an implementer start stays open',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		/** A lot whose implementer start is open (after the walk's records before it), with that start's run and `at`. */
		function lotWithOpenImplementer(): { lot: StationLot; open: { run: string; at: string } } {
			const lot = createStationLot()
			recordWalkUpTo({ lot, station: 'implementer', step: 1 })
			station(lot, ['start', 'implementer', '--step', '1'])
			return { lot, open: startOf({ lot, name: 'implementer' }) }
		}

		it.each([
			{ title: 'without --json', flags: [] as string[] },
			{ title: 'with --json', flags: ['--json'] },
		])(
			'an implementer start open, end of its own run $title -> exit 0, the end written, no end implementer line and no open key',
			({ flags }) => {
				const { lot, open } = lotWithOpenImplementer()
				const count = eventsOf(lot).length

				const ended = station(lot, ['end', 'implementer', '--run', open.run, ...flags])
				const written = eventsOf(lot).slice(count)

				expect({
					exitCode: ended.exitCode,
					written: written.map((event) => event.kind),
					namesEndRoute: ended.output.includes('end implementer --run'),
					namesOpenKey: ended.output.includes('"open"'),
				}).toEqual({
					exitCode: 0,
					written: ['station.end'],
					namesEndRoute: false,
					namesOpenKey: false,
				})
			},
		)
	},
)

/** A lot on which the walk's order is not enforced: its calls, and the words of its test-writer start. */
type OpenStationScene = {
	name: string
	lotFolder: string
	call: (words: string[]) => CommandResult
	testWriter: string[]
}

const TEST_WRITER_WORDS = ['start', 'test-writer', '--step', '1']

function sceneOf(lot: StationLot): OpenStationScene {
	return {
		name: lot.name,
		lotFolder: lot.lotFolder,
		call: (words) => station(lot, words),
		testWriter: TEST_WRITER_WORDS,
	}
}

/** `other` started, then a question asked: a question comes before the running station in the walk. */
function questionOpen(): OpenStationScene {
	const lot = createStationLot()
	station(lot, ['start', 'other'])
	writeQuestion({ lot })
	return sceneOf(lot)
}

/** `other` started on a simulated lot, which has no walk. */
function simulated(): OpenStationScene {
	const lot = createStationLot({ simulated: true })
	station(lot, ['start', 'other'])
	return sceneOf(lot)
}

/** `other` started on a lot reopened already, whose test-writer starts with `--reopen`. */
function reopenedAlready(): OpenStationScene {
	const lot = reopenableLot()
	writeReopen({ lot })
	function call(words: string[]): CommandResult {
		return startIn({ lot, words, now: VERB_NOW, host: reopenHost({ head: lot.head }).host })
	}
	call(['start', 'other'])
	return {
		name: LOT_NAME,
		lotFolder: lot.lotFolder,
		call,
		testWriter: reopenWords({ reason: REOPEN_REASON }),
	}
}

/** The scene's test-writer started: what an end of the other run reads, and the command that ends the test-writer. */
function withTestWriterStarted(scene: OpenStationScene) {
	const started = scene.call(scene.testWriter)
	const events = recordsOf(scene).events
	const starts = events.filter((event) => event.kind === 'station.start') as unknown as {
		station: string
		run: string
		at: string
	}[]
	const other = starts.find((event) => event.station === 'other')
	const writer = starts.find((event) => event.station === 'test-writer')
	return {
		started: started.exitCode,
		otherRun: other?.run ?? 'no-run',
		writer,
		count: events.length,
		end: `dialecte lot station ${scene.name} end test-writer --run ${writer?.run}`,
	}
}

/** The kinds of the events the lot holds past the first `count`. */
function kindsAfter(params: { scene: OpenStationScene; count: number }): string[] {
	return recordsOf(params.scene)
		.events.slice(params.count)
		.map((event) => event.kind)
}

const OPEN_STATION_TEXT_ROWS = [
	{ title: 'with a question open', given: questionOpen },
	{ title: 'on a simulated lot', given: simulated },
	{ title: 'on a lot reopened already', given: reopenedAlready },
]

const OPEN_STATION_JSON_ROWS = [{ title: 'with a question open, --json', given: questionOpen }]

describe(
	'lot station end of a station that left a test-writer start open',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(OPEN_STATION_TEXT_ROWS)(
			'other then test-writer started $title, end of the other run -> exit 0, one station.end, the answer holds the test-writer end command',
			({ given }) => {
				const scene = given()
				const { started, otherRun, count, end } = withTestWriterStarted(scene)

				const ended = scene.call(['end', 'other', '--run', otherRun])

				expect({
					started,
					exitCode: ended.exitCode,
					written: kindsAfter({ scene, count }),
					open: ended.output.includes(end),
				}).toEqual({ started: 0, exitCode: 0, written: ['station.end'], open: true })
			},
		)

		it.each(OPEN_STATION_JSON_ROWS)(
			'other then test-writer started $title, end of the other run -> exit 0, one station.end, the answer holds the test-writer end command',
			({ given }) => {
				const scene = given()
				const { started, otherRun, writer, count, end } = withTestWriterStarted(scene)

				const ended = scene.call(['end', 'other', '--run', otherRun, '--json'])

				expect({
					started,
					exitCode: ended.exitCode,
					written: kindsAfter({ scene, count }),
					open: (JSON.parse(ended.output) as Record<string, unknown>).open,
				}).toEqual({
					started: 0,
					exitCode: 0,
					written: ['station.end'],
					open: { station: 'test-writer', run: writer?.run, at: writer?.at, end },
				})
			},
		)
	},
)
