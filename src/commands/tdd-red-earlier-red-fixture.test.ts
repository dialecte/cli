/**
 * A second `tdd red` at production put back, when a fixture the case reads from disk left the text its red was taken
 * at: the earlier red no longer counts. Each row runs real vitest runs in the worktree of its own lot.
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import {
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

const FIXTURE_FILE = 'test/fixtures/three.txt'

/** The test file of `add` reading its expected value from a fixture on disk. */
const ADD_TEST_WITH_FIXTURE = `import { readFileSync } from 'node:fs'\n${ADD_TEST.replace('toBe(3)', `toBe(Number(readFileSync('${FIXTURE_FILE}', 'utf8')))`)}`

const ROLLBACK_LINE_START = 'rollback: production moved back'

const UNCOUNTED_ROUTE =
	"not counted: prove the code put back first with tdd green of the cases already green (or once production moves forward), then tdd red, then tdd green at production not moved back; with no case green yet that passes here: leave production as it is; in a lot, a person voids the red of each case whose receipts were taken at the later code, from its package's folder in the main checkout (lot voided '<file>::<case>' <reason> --by <person> --lot <lot>), then run tdd red again; a voided case needs a new red and its green, or a person's signature; for a package that is new in the lot there is no way yet: a person cannot sign for it from the main checkout"

type Row = {
	row: string
	/** The files committed at the lot base, beside the stub. */
	committed?: Record<string, string>
	/** The files written with the put-back, beside the committed stub. */
	restored: Record<string, string>
	/** The files removed with the put-back. */
	deleted: readonly string[]
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'tdd red at production put back, with a fixture of the case no longer as its red read it',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each<Row>([
			{
				row: 'R-7 a fixture the case reads put back to its lot base text → exit 1, the red not proved',
				committed: { [FIXTURE_FILE]: '4\n' },
				restored: { [FIXTURE_FILE]: '4\n' },
				deleted: [],
			},
			{
				row: 'R-8 a fixture the case reads, new in the lot, deleted → exit 1, the red not proved',
				restored: {},
				deleted: [FIXTURE_FILE],
			},
		])('$row', async ({ committed, restored, deleted }) => {
			const lot = createStepLot({
				extraPackage: { type: 'module' },
				files: { [ADD_FILE]: ADD_STUB, ...committed },
			})
			const cwd = lot.worktree
			linkVitest(cwd)
			function stationCall(words: string[]) {
				return runLot({ cwd, argv: ['station', lot.name, ...words, '--json'] })
			}

			const started = stationCall(['start', 'test-writer', '--step', '1'])
			writeFiles({
				root: cwd,
				files: {
					[ADD_FILE]: NEW_STUB,
					[FIXTURE_FILE]: '3\n',
					[ADD_TEST_FILE]: ADD_TEST_WITH_FIXTURE,
				},
			})
			const first = await runTdd({ cwd, argv: ['red'], now: () => TDD_NOW })
			writeFiles({ root: cwd, files: { [ADD_FILE]: ADD_STUB, ...restored } })
			for (const file of deleted) rmSync(join(cwd, file))
			const second = await runTdd({ cwd, argv: ['red'], now: () => LATER })
			const ended = stationCall([
				'end',
				'test-writer',
				'--run',
				String(JSON.parse(started.output).run),
			])
			const { station } = JSON.parse(
				runLot({ cwd, argv: ['status', lot.name, '--json'] }).output,
			) as { station: { station: string | null; check: string | null; why: string } }
			const lines = second.output.split('\n')
			const rollbackAt = lines.findIndex((line) => line.includes(ROLLBACK_LINE_START))

			expect({
				setup: [started.exitCode, first.exitCode, ended.exitCode],
				exit: second.exitCode,
				route: rollbackAt < 0 ? second.output : lines[rollbackAt + 1],
				next: station.station ?? station.check,
				why: station.why,
			}).toEqual({
				setup: [0, 0, 0],
				exit: 1,
				route: UNCOUNTED_ROUTE,
				next: 'tdd-red',
				why: 'test-writer step 1 ended, red not proved',
			})
		})
	},
)
