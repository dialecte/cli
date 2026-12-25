/**
 * `lot station start` follows the walk's next (NXT-1 D1): a start the walk does not ask is refused, exit 2, nothing
 * written, naming the walk's next, its `why` and, for a skippable review, the person's skip; the walk's own station, a
 * retry, a back-edge, an `--event` repeat, a re-entry, a check's repair, a name outside the walk, a simulated lot and an
 * unanswering walk are accepted. Rows record the walk up to `at`, run their `calls`, then the call under test. Then
 * the walk such starts leave: a strong run's end line in `lot status`, a re-entry re-walked from its red.
 */
import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import {
	createStationLot,
	eventsOf,
	recordWalkUpTo,
	recordWalkUpToSnapshot,
} from '../../test/lot-station-workspace.ts'
import { judgingStation } from '../../test/runner-attestation.ts'
import {
	playMoves,
	setIdentityEffort,
	writeLotBrief,
} from '../../test/station-records-workspace.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { readStationNext } from '../lib/store/station-records.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** Where a row's walk stops: the station it names (at its step or round), or the snapshot of `snapshot`. */
type At = { station?: string; step?: number; round?: number; steps?: number; snapshot?: number }

type Row = {
	name: string
	/** The walk recorded up to here; a simulated lot with no record when left out. */
	at?: At
	/** `lot station` calls run after the walk, before the one under test. */
	calls?: string[][]
	words: string[]
	expected: (lot: StationLot) => Record<string, unknown>
}

/** A row as an each-case: its whole name as the title (vitest cuts a long `$name` field), then the row. */
function titled(row: Row): [string, Row] {
	return [row.name, row]
}

/** A working lot of effort medium (the brief's `steps`, one when left out), the walk recorded up to `at`. */
function lotAt(at: At | undefined): StationLot {
	if (at === undefined) return createStationLot({ simulated: true })
	const lot = createStationLot()
	setIdentityEffort({ lot, level: 'medium' })
	if (at.steps !== undefined) writeLotBrief({ lot, stepCount: at.steps })
	if (at.snapshot !== undefined) recordWalkUpToSnapshot({ lot, round: at.snapshot })
	else recordWalkUpTo({ lot, station: at.station ?? 'test-writer', step: at.step, round: at.round })
	return lot
}

/** The run and time of the last start of `name` in the lot's events. */
function openRunOf(params: { lot: StationLot; station: string }): { run: string; at: string } {
	const start = eventsOf(params.lot)
		.map((event) => event as unknown as { kind: string; station: string; run: string; at: string })
		.filter((event) => event.kind === 'station.start' && event.station === params.station)
		.at(-1)
	if (start === undefined) throw new Error(`no ${params.station} start`)
	return { run: start.run, at: start.at }
}

/** `text` as a regular expression matching it literally. */
function escaped(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A refusal: exit 2, the line (a string or a matcher), nothing written. */
function refused(output: unknown): Record<string, unknown> {
	return { exitCode: 2, output, written: 0 }
}

/** An accepted start: exit 0, one event written. */
function accepted(): Record<string, unknown> {
	return { exitCode: 0, written: 1 }
}

/** The refusal of a start while the walk asks test-reviewer step 1 (the FC-2 and 0731 shape). */
function testReviewerRefusal(lot: StationLot): Record<string, unknown> {
	return refused(
		`lot station: refused: ${lot.name}'s next station is test-reviewer (step 1): step 1: tests not reviewed; start it, or a person signs its skip: dialecte lot station ${lot.name} skip test-reviewer --step 1 --by <who> --reason "<why>" (from the main checkout)`,
	)
}

/** A refusal whose line starts with the walk's next and holds `pattern` after it. */
function refusedNaming(params: { lot: StationLot; pattern: string }): Record<string, unknown> {
	return refused(
		expect.stringMatching(
			new RegExp(`^lot station: refused: ${escaped(params.lot.name)}'s next .*${params.pattern}`),
		),
	)
}

/** A refusal holding the end line of the open run of `name`. */
function refusedEnding(params: { lot: StationLot; station: string }): Record<string, unknown> {
	const { run } = openRunOf(params)
	return refused(
		expect.stringContaining(
			`dialecte lot station ${params.lot.name} end ${params.station} --run ${run}`,
		),
	)
}

const TEST_WRITER_RAN = [
	['start', 'test-writer', '--step', '1'],
	['end', 'test-writer', '--run', RUN_TOKEN],
]
const FIXER_FIXED = [
	['start', 'fixer', '--round', '1'],
	['end', 'fixer', '--run', RUN_TOKEN, '--verdict', 'fixed'],
]
const STRONG_OPEN = [['start', 'implementer-strong', '--step', '1']]
const IMPLEMENTER_STEP_1 = ['start', 'implementer', '--step', '1']
const TEST_WRITER_STEP_1 = ['start', 'test-writer', '--step', '1']

const REFUSED_ROWS: Row[] = [
	{
		name: 'R1: FC-2 shape: test-writer ended, red proved, start implementer --step 1 -> refused naming test-reviewer and the skip',
		at: { station: 'test-reviewer', step: 1 },
		words: IMPLEMENTER_STEP_1,
		expected: testReviewerRefusal,
	},
	{
		name: '0731: tests approved, the test-writer ran again, red proved, start implementer --step 1 -> refused naming test-reviewer and the why',
		at: { station: 'implementer', step: 1 },
		calls: [...TEST_WRITER_RAN, ['walk-to-test-reviewer']],
		words: IMPLEMENTER_STEP_1,
		expected: testReviewerRefusal,
	},
	{
		name: 'R18: next test-reviewer step 1, start test-reviewer without --step -> refused (its end could never be placed)',
		at: { station: 'test-reviewer', step: 1 },
		words: ['start', 'test-reviewer'],
		expected: testReviewerRefusal,
	},
	{
		name: 'R3: red not proved (the check is next), start test-reviewer --step 1 -> refused naming the check and its why',
		at: { station: 'test-writer', step: 1 },
		calls: TEST_WRITER_RAN,
		words: ['start', 'test-reviewer', '--step', '1'],
		expected: (lot) =>
			refusedNaming({ lot, pattern: 'tdd.red.*: test-writer step 1 ended, red not proved' }),
	},
	{
		name: 'R4: reviewer round 1 running, start independent-reviewer -> refused naming the running reviewer and its end line',
		at: { station: 'reviewer', round: 1 },
		calls: [['start', 'reviewer', '--round', '1']],
		words: ['start', 'independent-reviewer'],
		expected: function runningReviewer(lot) {
			const open = openRunOf({ lot, station: 'reviewer' })
			return refused(
				expect.stringMatching(
					new RegExp(
						`^${escaped(`lot station: refused: ${lot.name}'s next station is reviewer (round 1): reviewer running since ${open.at} (run ${open.run})`)}.*${escaped(`dialecte lot station ${lot.name} end reviewer --run ${open.run}`)}`,
					),
				),
			)
		},
	},
	{
		name: 'R17: next the snapshot of round 1, start independent-reviewer -> refused naming lot snapshot',
		at: { snapshot: 1 },
		words: ['start', 'independent-reviewer'],
		expected: (lot) =>
			refusedNaming({ lot, pattern: escaped(`dialecte lot snapshot ${lot.name} --round 1`) }),
	},
	{
		name: 'R21: implementer-strong step 1 running, start implementer --step 1 -> refused naming end implementer-strong --run',
		at: { station: 'implementer', step: 1 },
		calls: STRONG_OPEN,
		words: IMPLEMENTER_STEP_1,
		expected: (lot) => refusedEnding({ lot, station: 'implementer-strong' }),
	},
	{
		name: 'R21: implementer-strong step 1 running, start test-writer --step 1 -> refused (no re-entry while an edit runs)',
		at: { station: 'implementer', step: 1 },
		calls: STRONG_OPEN,
		words: TEST_WRITER_STEP_1,
		expected: (lot) => refusedEnding({ lot, station: 'implementer-strong' }),
	},
	{
		name: 'R22: a round claim (tdd green) next, start implementer without --step -> refused naming the check',
		at: { station: 'fixer', round: 1 },
		calls: FIXER_FIXED,
		words: ['start', 'implementer'],
		expected: (lot) => refusedNaming({ lot, pattern: 'tdd.green' }),
	},
	{
		name: "R12 / END-1 R4-1: round 2 snapshotted and reviewed, start adjudicator --round 1 -> the round refusal alone, one line, not the walk's",
		at: { station: 'fixer', round: 2 },
		words: ['start', 'adjudicator', '--round', '1'],
		expected: () =>
			refused('lot station: round 1 is not the current round (highest reviewed round 2)'),
	},
]

const ACCEPTED_ROWS: Row[] = [
	{
		name: 'R2: next test-reviewer step 1, start it -> accepted',
		at: { station: 'test-reviewer', step: 1 },
		words: ['start', 'test-reviewer', '--step', '1'],
		expected: accepted,
	},
	{
		name: 'R2: implementer ended limit (the walk asks it again), start implementer --step 1 -> accepted',
		at: { station: 'implementer', step: 1 },
		calls: [IMPLEMENTER_STEP_1, ['end', 'implementer', '--run', RUN_TOKEN, '--verdict', 'limit']],
		words: IMPLEMENTER_STEP_1,
		expected: accepted,
	},
	{
		name: 'R2: back-edge: reviewer round 1 asked a fix, start fixer --round 1 -> accepted',
		at: { station: 'fixer', round: 1 },
		words: ['start', 'fixer', '--round', '1'],
		expected: accepted,
	},
	{
		name: 'R2: an --event repeat of the open implementer start -> already, nothing written',
		at: { station: 'implementer', step: 1 },
		calls: [[...IMPLEMENTER_STEP_1, '--event', 'h-7']],
		words: [...IMPLEMENTER_STEP_1, '--event', 'h-7'],
		expected: () => ({
			exitCode: 0,
			written: 0,
			output: expect.stringContaining('already recorded'),
		}),
	},
	{
		name: 'BUILD-NOTES 0731 (2): test-writer step 1 ended, red not proved, start test-writer --step 1 -> accepted (re-entry)',
		at: { station: 'test-writer', step: 1 },
		calls: TEST_WRITER_RAN,
		words: TEST_WRITER_STEP_1,
		expected: accepted,
	},
	{
		name: 'R4: test-reviewer step 1 running, its retry (test-reviewer --step 1) -> accepted',
		at: { station: 'test-reviewer', step: 1 },
		calls: [['start', 'test-reviewer', '--step', '1']],
		words: ['start', 'test-reviewer', '--step', '1'],
		expected: accepted,
	},
	{
		name: 'R5: a simulated lot, start implementer --step 1 on no record -> accepted (not enforced)',
		words: IMPLEMENTER_STEP_1,
		expected: accepted,
	},
	{
		name: 'R5: the walk unknown (a tdd ledger, no station recorded), start implementer --step 1 -> accepted',
		at: {},
		calls: [['tdd-ledger-red']],
		words: IMPLEMENTER_STEP_1,
		expected: accepted,
	},
	{
		name: 'R14: the claim check next (implementer ended), start implementer --step 1 -> accepted',
		at: { station: 'implementer', step: 1 },
		calls: [IMPLEMENTER_STEP_1, ['end', 'implementer', '--run', RUN_TOKEN]],
		words: IMPLEMENTER_STEP_1,
		expected: accepted,
	},
	{
		name: 'R14: the closing gate-full next (review approved), start implementer --step 1 -> accepted',
		at: { station: 'reviewer', round: 1 },
		calls: [
			['start', 'reviewer', '--round', '1'],
			['end', 'reviewer', '--run', RUN_TOKEN, '--verdict', 'approve'],
		],
		words: IMPLEMENTER_STEP_1,
		expected: accepted,
	},
	...['eval-runner', 'grader', 'a-free-name'].map((name) => ({
		name: `R15: next test-reviewer step 1, start ${name} -> accepted (not enforced)`,
		at: { station: 'test-reviewer', step: 1 },
		words: ['start', name],
		expected: accepted,
	})),
	{
		name: 'R16: reviewer round 1 next on a two-step brief, start test-writer --step 2 -> accepted (re-entry)',
		at: { station: 'reviewer', round: 1, steps: 2 },
		words: ['start', 'test-writer', '--step', '2'],
		expected: accepted,
	},
	{
		name: 'R21: next implementer step 1, start implementer-strong --step 1 -> accepted',
		at: { station: 'implementer', step: 1 },
		words: ['start', 'implementer-strong', '--step', '1'],
		expected: accepted,
	},
	...[IMPLEMENTER_STEP_1, TEST_WRITER_STEP_1].map((words) => ({
		name: `R22: a round gate-fast next, start ${words.slice(1).join(' ')} -> accepted (re-enters the step)`,
		at: { station: 'fixer', round: 1 },
		calls: FIXER_FIXED,
		words,
		expected: accepted,
	})),
]

/** The row's lot, its walk and calls recorded (`walk-to-test-reviewer`: the walk to test-reviewer step 1; `tdd-ledger-red`: a red ledger entry). */
function givenOf(row: Pick<Row, 'at' | 'calls'>): StationLot {
	const lot = lotAt(row.at)
	for (const words of row.calls ?? [])
		if (words[0] === 'walk-to-test-reviewer')
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
		else if (words[0] === 'tdd-ledger-red') playMoves({ lot, moves: [{ ledger: 'red' }] })
		else judgingStation({ lot, words })
	return lot
}

/** The row's call under test: its exit, its output and how many events it wrote. */
function actOf(params: { lot: StationLot; words: string[] }): Record<string, unknown> {
	const before = eventsOf(params.lot).length
	const result = judgingStation({ lot: params.lot, words: params.words })
	return {
		exitCode: result.exitCode,
		output: result.output,
		written: eventsOf(params.lot).length - before,
	}
}

describe(
	'lot station start: a start the walk does not ask is refused (NXT-1 D1)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(REFUSED_ROWS.map(titled))('%s', (_title, row) => {
			const lot = givenOf(row)

			expect(actOf({ lot, words: row.words })).toEqual(row.expected(lot))
		})
	},
)

describe(
	'lot station start: what the walk asks, or does not enforce, is accepted',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ACCEPTED_ROWS.map(titled))('%s', (_title, row) => {
			const lot = givenOf(row)

			expect(actOf({ lot, words: row.words })).toMatchObject(row.expected(lot))
		})
	},
)

/** The walk's next of the lot: its kind, station, check, step, round and why. */
function walkNextOf(lot: StationLot): unknown {
	const { lotFolder } = lot
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) throw new Error(`no lot at ${lotFolder}`)
	const next = readStationNext({ lotFolder, input })?.next
	if (next === undefined) return undefined
	const { kind, station: name, check, step, round, why } = next
	return { kind, station: name, check, step, round, why }
}

describe('the walk as ordered starts leave it', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('R21: an implementer-strong run open -> lot status prints its end line with the raw name', () => {
		const lot = givenOf({
			at: { station: 'implementer', step: 1 },
			calls: STRONG_OPEN,
		})
		const { run } = openRunOf({ lot, station: 'implementer-strong' })

		const status = runLot({ cwd: lot.cwd, argv: ['status', lot.name] })

		expect(status.output).toContain(
			`dialecte lot station ${lot.name} end implementer-strong --run ${run}`,
		)
	})

	it('R16: a test-writer re-entry of the second step during the rounds, ended -> the walk re-walks that step from its red', () => {
		const lot = givenOf({
			at: { station: 'reviewer', round: 1, steps: 2 },
			calls: [
				['start', 'test-writer', '--step', '2'],
				['end', 'test-writer', '--run', RUN_TOKEN],
			],
		})

		expect(walkNextOf(lot)).toEqual({
			kind: 'check',
			station: null,
			check: 'tdd-red',
			step: 2,
			round: null,
			why: 'test-writer step 2 ended, red not proved',
		})
	})
})
