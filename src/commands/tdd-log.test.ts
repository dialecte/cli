/** `dialecte tdd log`: the runs a lot keeps, read back. */
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	RUN_FAILING_CALL,
	RUN_NOW,
	RUN_PRODUCTION,
	RUN_PRODUCTION_FILE,
	RUN_TEST_FILE,
	runTestText,
} from '../../test/tdd-runs.constants.ts'
import { createLotVitestPackage } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { ownLotFolderOf } from '../lib/design/design-gate.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

/** `tdd <argv>` in `cwd`. */
async function ran(params: { cwd: string; argv: string[] }) {
	const result = await runTdd({ cwd: params.cwd, argv: params.argv, now: () => RUN_NOW })
	return { exit: result.exitCode, lines: result.output.split('\n') }
}

/** The JSON of the answer; an empty object when it is none. */
function jsonOf(lines: string[]): { schema?: number; runs?: object[]; run?: object } {
	const text = lines.join('\n')
	return text.startsWith('{') ? JSON.parse(text) : {}
}

/** `jsonOf`, an answer that does not parse read as none. */
function jsonOrNone(lines: string[]): object {
	try {
		return jsonOf(lines)
	} catch {
		return {}
	}
}

/** A lot with a failing new case, and another package of the repository under `packages/b`. */
function logLot(): string {
	const { root } = createLotVitestPackage({
		files: {
			[RUN_PRODUCTION_FILE]: RUN_PRODUCTION,
			'packages/b/package.json': '{ "name": "b", "type": "module" }\n',
		},
	})
	writeFiles({ root, files: { [RUN_TEST_FILE]: runTestText([RUN_FAILING_CALL]) } })
	return root
}

/** The list line of a run: its number, start, exit, duration and arguments. */
function listLine(params: { run: number; exit: number; argv: string }): RegExp {
	const { run, exit, argv } = params
	return new RegExp(`^${run}  ${RUN_NOW.toISOString()}  exit ${exit}  .+  ${argv}$`)
}

describe('tdd log', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('after a red and a green → one line per run, oldest first', async () => {
		const root = logLot()
		const red = await ran({ cwd: root, argv: ['red'] })
		const green = await ran({ cwd: root, argv: ['green'] })

		const log = await ran({ cwd: root, argv: ['log'] })

		expect(log).toEqual({
			exit: 0,
			lines: [
				expect.stringMatching(listLine({ run: 1, exit: red.exit, argv: 'red' })),
				expect.stringMatching(listLine({ run: 2, exit: green.exit, argv: 'green' })),
			],
		})
	})

	it('a run in another package of the lot → its line names the package', async () => {
		const root = logLot()
		await ran({ cwd: join(root, 'packages', 'b'), argv: ['red', 'src/none.test.ts'] })

		const log = await ran({ cwd: root, argv: ['log'] })

		expect(log.lines).toEqual([
			expect.stringMatching(/ {2}red src\/none\.test\.ts {2}in packages\/b$/),
		])
	})

	it('no run yet → says so', async () => {
		const root = logLot()

		const log = await ran({ cwd: root, argv: ['log'] })

		expect(log).toEqual({ exit: 0, lines: ['tdd log: no run recorded'] })
	})

	it('a run → its steps, then its output, line for line', async () => {
		const root = logLot()
		const red = await ran({ cwd: root, argv: ['red'] })

		const log = await ran({ cwd: root, argv: ['log', '1'] })

		expect(log.exit).toBe(0)
		expect(log.lines[0]).toMatch(/^tdd red: vitest {2}1 test file\(s\) {2}.+/)
		expect(log.lines.slice(1)).toEqual(red.lines)
	})

	it('--json of the list → the records without their output', async () => {
		const root = logLot()
		await ran({ cwd: root, argv: ['red'] })

		const log = await ran({ cwd: root, argv: ['log', '--json'] })

		const answer = jsonOf(log.lines)
		expect(answer).toMatchObject({ schema: 1, runs: [{ run: 1, verb: 'red', argv: ['red'] }] })
		expect(answer.runs?.[0]).not.toHaveProperty('output')
	})

	it('--json of one run → the record whole', async () => {
		const root = logLot()
		const red = await ran({ cwd: root, argv: ['red'] })

		const log = await ran({ cwd: root, argv: ['log', '1', '--json'] })

		expect(jsonOf(log.lines)).toMatchObject({
			schema: 1,
			run: { run: 1, verb: 'red', output: red.lines },
		})
	})

	it('--json of a run whose argument holds a direction mark → still JSON', async () => {
		const root = logLot()
		const marked = `src/none\u202e.test.ts`
		await ran({ cwd: root, argv: ['red', marked] })

		const log = await ran({ cwd: root, argv: ['log', '--json'] })

		expect(jsonOrNone(log.lines)).toMatchObject({ runs: [{ argv: ['red', marked] }] })
	})

	it('a run file that holds no record → skipped, the other runs listed', async () => {
		const root = logLot()
		await ran({ cwd: root, argv: ['red'] })
		writeFiles({
			root: join(`${ownLotFolderOf({ cwd: root })}`, STORE_FILES.tddRuns),
			files: { '2.json': 'null\n', '3.json': '{}\n' },
		})

		const log = await ran({ cwd: root, argv: ['log'] }).catch(() => ({ lines: [] }))

		expect(log).toEqual({
			exit: 0,
			lines: [expect.stringMatching(listLine({ run: 1, exit: 0, argv: 'red' }))],
		})
	})

	it('runs 1, 2 and 10 → listed by number', async () => {
		const root = logLot()
		const record = { at: RUN_NOW.toISOString(), exit: 0, durationMs: 1, argv: ['red'] }
		writeFiles({
			root: join(`${ownLotFolderOf({ cwd: root })}`, STORE_FILES.tddRuns),
			files: Object.fromEntries(
				[1, 2, 10].map((run) => [
					`${run}.json`,
					`${JSON.stringify({ ...record, run, steps: [], output: [], package: '' })}\n`,
				]),
			),
		})

		const log = await ran({ cwd: root, argv: ['log'] })

		expect(log).toEqual({
			exit: 0,
			lines: [1, 2, 10].map((run) =>
				expect.stringMatching(listLine({ run, exit: 0, argv: 'red' })),
			),
		})
	})

	it.each(['7', 'seven'])('an unknown run %s → exit 2, naming the list', async (word) => {
		const root = logLot()
		await ran({ cwd: root, argv: ['red'] })

		const log = await ran({ cwd: root, argv: ['log', word] })

		expect(log).toEqual({ exit: 2, lines: [expect.stringContaining('`dialecte tdd log`')] })
	})

	it("outside a lot's worktree → exit 2, saying so", async () => {
		const root = createVitestPackage({})

		const log = await ran({ cwd: root, argv: ['log'] })

		expect(log).toEqual({ exit: 2, lines: [expect.stringMatching(/lot's own worktree/)] })
	})
})
