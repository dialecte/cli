/**
 * A second `tdd red` at production put back, inside a test-writer station: it passes when every case it flagged keeps
 * an earlier red that still counts, and the lot status then asks the test review. Each row runs real vitest runs in
 * the worktree of its own lot.
 */
import { writeFiles } from '../../test/scratch-repository.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import {
	ADD_CODE,
	ADD_FILE,
	ADD_STUB,
	ADD_TEST,
	ADD_TEST_FILE,
	TDD_NOW,
} from '../../test/step-events-tdd.constants.ts'
import { linkVitest } from '../../test/step-events-tdd.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

/** The time of the second red: a freeze of the same time as the first would not outdate it. */
const LATER = new Date(TDD_NOW.getTime() + 5 * 60_000)

/** The stub the station writes before its first red; the committed one is then put back. */
const NEW_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add, again')\n}\n"

const SUB_STUB =
	"export function sub(left: number, right: number): number {\n\tthrow new Error('not implemented: sub')\n}\n"
const SUB_TEST = [
	"import { sub } from './sub.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('sub', () => {",
	"\tit('three minus one → two', () => { expect(sub(3, 1)).toBe(2) })",
	'})',
	'',
].join('\n')

/** The test file of `add` with one line of code added outside the case's call. */
const ADD_TEST_WITH_OTHER_LINE = `${ADD_TEST}export const OTHER_VALUE = 1\n`

/** The test file of `add` taking its expected value from a test helper. */
const ADD_TEST_WITH_HELPER = `import { three } from '../test/three.ts'\n${ADD_TEST.replace('toBe(3)', 'toBe(three)')}`

/** The first words of the line every run that flags a receipt `rollback` prints; the route is the line after it. */
const ROLLBACK_LINE_START = 'rollback: production moved back'

const EARLIER_RED_ROUTE =
	'not counted, and not needed: each case above keeps its earlier red, which still counts; tdd green then takes production not moved back'

const UNCOUNTED_ROUTE =
	"not counted: prove the code put back first with tdd green of the cases already green (or once production moves forward), then tdd red, then tdd green at production not moved back; with no case green yet that passes here: leave production as it is; in a lot, a person voids the red of each case whose receipts were taken at the later code, from its package's folder in the main checkout (lot voided '<file>::<case>' <reason> --by <person> --lot <lot>), then run tdd red again; a voided case needs a new red and its green, or a person's signature; for a package that is new in the lot there is no way yet: a person cannot sign for it from the main checkout"

const NOT_PROVED = { next: 'tdd-red', why: 'test-writer step 1 ended, red not proved' }

/** The package committed at the lot base, vitest linked, the test file of `add` new in the worktree. */
function createLot(committed: Record<string, string> | undefined) {
	const lot = createStepLot({
		extraPackage: { type: 'module' },
		files: { [ADD_FILE]: ADD_STUB, ...committed },
	})
	linkVitest(lot.worktree)
	writeFiles({ root: lot.worktree, files: { [ADD_TEST_FILE]: ADD_TEST } })
	return lot
}

/** What the second red answers, and what the lot status asks then. */
function answerOf(params: {
	lot: ReturnType<typeof createLot>
	second: Awaited<ReturnType<typeof runTdd>>
}) {
	const { lot, second } = params
	const { station } = JSON.parse(
		runLot({ cwd: lot.worktree, argv: ['status', lot.name, '--json'] }).output,
	) as { station: { station: string | null; check: string | null; why: string } }
	const lines = second.output.split('\n')
	const rollbackAt = lines.findIndex((line) => line.includes(ROLLBACK_LINE_START))
	return {
		exit: second.exitCode,
		route: rollbackAt < 0 ? second.output : lines[rollbackAt + 1],
		next: station.station ?? station.check,
		why: station.why,
	}
}

type Row = {
	row: string
	/** The files committed at the lot base, beside the stub. */
	committed?: Record<string, string>
	/** The files written with the new stub, before the first red. */
	written?: Record<string, string>
	/** The files written with the put-back, beside the committed stub. */
	changed: Record<string, string>
	expected: { exit: number; route: string; next: string; why: string }
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'tdd red at production put back, over an earlier red of the same station',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each<Row>([
			{
				row: 'R-1 nothing else changed → exit 0, the earlier red still counts, the status asks the test review',
				changed: {},
				expected: {
					exit: 0,
					route: EARLIER_RED_ROUTE,
					next: 'test-reviewer',
					why: 'step 1: tests not reviewed',
				},
			},
			{
				row: 'R-2 a second test file with its stub, no earlier red → exit 1, the red not proved',
				changed: { 'src/sub.ts': SUB_STUB, 'src/sub.test.ts': SUB_TEST },
				expected: { exit: 1, route: UNCOUNTED_ROUTE, ...NOT_PROVED },
			},
			{
				row: 'R-3 a line of code added to the test file outside the case call → exit 1, the red not proved',
				changed: { [ADD_TEST_FILE]: ADD_TEST_WITH_OTHER_LINE },
				expected: { exit: 1, route: UNCOUNTED_ROUTE, ...NOT_PROVED },
			},
			{
				row: 'R-4 a test helper of the case edited with the put-back → exit 1, the red not proved',
				written: {
					'test/three.ts': 'export const three = 3\n',
					[ADD_TEST_FILE]: ADD_TEST_WITH_HELPER,
				},
				changed: { 'test/three.ts': 'export const three = 1 + 2\n' },
				expected: { exit: 1, route: UNCOUNTED_ROUTE, ...NOT_PROVED },
			},
			{
				row: 'R-6 a test helper of the case put back to its lot base text → exit 1, the red not proved',
				committed: { 'test/three.ts': 'export const three = 1 + 2\n' },
				written: {
					'test/three.ts': 'export const three = 3\n',
					[ADD_TEST_FILE]: ADD_TEST_WITH_HELPER,
				},
				changed: { 'test/three.ts': 'export const three = 1 + 2\n' },
				expected: { exit: 1, route: UNCOUNTED_ROUTE, ...NOT_PROVED },
			},
		])('$row', async ({ committed, written, changed, expected }) => {
			const lot = createLot(committed)
			const cwd = lot.worktree
			function stationCall(words: string[]) {
				return runLot({ cwd, argv: ['station', lot.name, ...words, '--json'] })
			}

			const started = stationCall(['start', 'test-writer', '--step', '1'])
			writeFiles({ root: cwd, files: { [ADD_FILE]: NEW_STUB, ...written } })
			const first = await runTdd({ cwd, argv: ['red'], now: () => TDD_NOW })
			writeFiles({ root: cwd, files: { [ADD_FILE]: ADD_STUB, ...changed } })
			const second = await runTdd({ cwd, argv: ['red'], now: () => LATER })
			const ended = stationCall([
				'end',
				'test-writer',
				'--run',
				String(JSON.parse(started.output).run),
			])
			expect({
				setup: [started.exitCode, first.exitCode, ended.exitCode],
				...answerOf({ lot, second }),
			}).toEqual({ setup: [0, 0, 0], ...expected })
		})
	},
)

describe(
	'tdd red at production put back, over a red a green has since spent',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('R-5 red, green, a test helper of the case edited, production put back → exit 1, the red not proved', async () => {
			const lot = createLot(undefined)
			const cwd = lot.worktree
			function stationCall(words: string[]) {
				return runLot({ cwd, argv: ['station', lot.name, ...words, '--json'] })
			}

			writeFiles({
				root: cwd,
				files: {
					[ADD_FILE]: NEW_STUB,
					'test/three.ts': 'export const three = 3\n',
					[ADD_TEST_FILE]: ADD_TEST_WITH_HELPER,
				},
			})
			const first = await runTdd({ cwd, argv: ['red'], now: () => TDD_NOW })
			writeFiles({ root: cwd, files: { [ADD_FILE]: ADD_CODE } })
			const green = await runTdd({ cwd, argv: ['green'], now: () => TDD_NOW })
			// the other production file keeps the put-back from being a return to a whole earlier state
			writeFiles({
				root: cwd,
				files: {
					[ADD_FILE]: ADD_STUB,
					'src/sub.ts': SUB_STUB,
					'test/three.ts': 'export const three = 4\n',
				},
			})
			const started = stationCall(['start', 'test-writer', '--step', '1'])
			const second = await runTdd({ cwd, argv: ['red'], now: () => LATER })
			const ended = stationCall([
				'end',
				'test-writer',
				'--run',
				String(JSON.parse(started.output).run),
			])

			expect({
				setup: [first.exitCode, green.exitCode, started.exitCode, ended.exitCode],
				...answerOf({ lot, second }),
			}).toEqual({ setup: [0, 0, 0, 0], exit: 1, route: UNCOUNTED_ROUTE, ...NOT_PROVED })
		})
	},
)
