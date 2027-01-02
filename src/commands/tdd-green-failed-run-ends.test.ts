/**
 * The same refusals by how the runner ended (a signal, a stall, no report), and the cases left out: those the run's
 * report shows as skipped.
 */
import { realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	breakHook,
	closedPackage,
	gateOf,
	gatedCasesPackage,
	green,
	lastReceiptOf,
	mendHook,
	refusals,
	refusedGate,
	tdd,
} from '../../test/failed-green-run-workspace.ts'
import * as fixture from '../../test/failed-green-run.constants.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createNodePackage } from '../../test/tdd-runners-node-workspace.ts'
import { createPythonPackage } from '../../test/tdd-runners-python-workspace.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runChild } from '../lib/progress/run-child.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

/** Every run goes through to the real one, but where a case stands in for the runner's process. */
vi.mock('../lib/progress/run-child.ts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../lib/progress/run-child.ts')>()
	return { ...actual, runChild: vi.fn(actual.runChild) }
})

afterEach(() => {
	vi.unstubAllEnvs()
})

const HOOK_LINE = 'src/calc.test.ts: Error: setup broke (src/calc.test.ts:3)'

const STALLED_LINE =
	'tdd green: vitest stalled: no output, no CPU for 10 m 0 s; its processes, killed: 424242 R 2 m 0 s node server.js'
const EDITED_A = 'test edited after red  src/calc.test.ts::a'

/** The vitest run of the test files is not run: it writes `cases` as its report, if any, and ends as given. */
async function standInRunner(params: {
	root: string
	cases?: { name: string; state: string }[]
	exitCode?: number
	signalled?: boolean
	stalled?: boolean
}): Promise<void> {
	const actual = await vi.importActual<typeof import('../lib/progress/run-child.ts')>(
		'../lib/progress/run-child.ts',
	)
	vi.mocked(runChild).mockImplementation(async (child) => {
		// the probe of the vitest projects runs first, for real
		if (!child.args.includes('--includeTaskLocation')) return actual.runChild(child)
		vi.mocked(runChild).mockImplementation(actual.runChild)
		const reportPath = child.environment?.DIALECTE_TDD_REPORT
		if (params.cases && reportPath) {
			const cases = params.cases.map((each) => ({ ...each, project: '', errors: [] }))
			const file = join(realpathSync(params.root), fixture.TEST_FILE)
			writeFileSync(reportPath, JSON.stringify([{ file, runner: 'vitest', errors: [], cases }]))
		}
		child.onExit?.(params.signalled ? null : (params.exitCode ?? null))
		return {
			exitCode: params.exitCode,
			output: '',
			...(params.stalled && {
				stalled: { processes: [], report: '  424242 R 2 m 0 s node server.js' },
			}),
		}
	})
}

describe(
	'tdd green on a failed run: how it ended and what it skipped',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('F9 a signal after a report with a failed and a passed closed case → only the failed one refused', async () => {
			const root = await closedPackage()
			await standInRunner({
				root,
				cases: [
					{ name: 'a', state: 'failed' },
					{ name: 'b', state: 'passed' },
				],
				signalled: true,
				exitCode: 137,
			})

			const run = await green({ root })

			expect(run).toEqual({
				exitCode: 1,
				lines: [
					'tdd green: vitest was ended by a signal:',
					'failed: src/calc.test.ts > a',
					fixture.stoppedLine(1),
				],
				added: refusals({ names: ['a'], reason: fixture.STOPPED_REASON }),
			})
		})

		it('F10 a signal and no report → no receipt, no added line', async () => {
			const root = await closedPackage()
			await standInRunner({ root, signalled: true, exitCode: 137 })

			const run = await green({ root })

			expect(run).toEqual({
				exitCode: 1,
				lines: ['tdd green: vitest wrote no report (exit 137):'],
				added: [],
			})
		})

		it('F11 a stalled run → every closed case refused', async () => {
			const root = await closedPackage()
			await standInRunner({ root, stalled: true })

			const run = await green({ root })

			expect({ ...run, lines: [run.lines[0], run.lines.at(-1)] }).toEqual({
				exitCode: 1,
				lines: [STALLED_LINE, fixture.failedRunLine(2)],
				added: refusals({ names: ['a', 'b'], reason: fixture.FAILED_REASON }),
			})
		})

		it('F15 a case its true skipIf skips → left out; mended, tdd green and gate --fast pass', async () => {
			const root = await gatedCasesPackage()
			vi.stubEnv(fixture.GATED_VARIABLE, '')
			breakHook()

			const failed = await green({ root })
			const gated = lastReceiptOf({ root, name: 'gated' })?.kind
			mendHook()
			const mended = await tdd({ root, argv: ['green'] })
			const gate = await gateOf(root)

			expect({
				failed,
				gated,
				mended: [mended.exitCode, mended.lines.at(-1)],
				gate: [gate.exitCode, gate.lines[0]],
			}).toEqual({
				failed: {
					exitCode: 1,
					lines: [fixture.UNEXPLAINED, HOOK_LINE, fixture.failedRunLine(1)],
					added: refusals({ names: ['a'], reason: fixture.FAILED_REASON }),
				},
				gated: 'unchanged',
				mended: [0, 'tdd green: 0 green, 1 unchanged, 0 refused'],
				gate: [0, 'ok    tdd  2 case(s) of the change: 2 unchanged'],
			})
		})

		it('F16 a skip clears no refusal: refused while it ran, skipped after → gate --fast still names it', async () => {
			const root = await gatedCasesPackage()
			breakHook()
			await tdd({ root, argv: ['green'] })
			vi.stubEnv(fixture.GATED_VARIABLE, '')

			const again = await green({ root })
			const gated = lastReceiptOf({ root, name: 'gated' })?.kind
			mendHook()
			await tdd({ root, argv: ['green'] })
			const gate = await gateOf(root)

			expect({ added: again.added, line: again.lines.at(-1), gated, gate }).toEqual({
				added: refusals({ names: ['a'], reason: fixture.FAILED_REASON }),
				line: fixture.failedRunLine(1),
				gated: 'refused',
				gate: refusedGate([`${fixture.TEST_FILE}::gated`]),
			})
		})

		it.each([
			{ id: 'F17 a stalled run', runner: { stalled: true }, first: STALLED_LINE },
			{
				id: 'F17 exit 127',
				runner: { exitCode: 127 },
				first: 'tdd green: vitest wrote no report (exit 127):',
			},
		])(
			'$id, no report → the case its condition would skip is refused too',
			async ({ runner, first }) => {
				const root = await gatedCasesPackage()
				vi.stubEnv(fixture.GATED_VARIABLE, '')
				await standInRunner({ root, ...runner })

				const run = await green({ root })

				expect({
					exitCode: run.exitCode,
					first: run.lines[0],
					added: run.added,
					line: run.lines.at(-1),
				}).toEqual({
					exitCode: 1,
					first,
					added: refusals({ names: ['a', 'gated'], reason: fixture.FAILED_REASON }),
					line: fixture.failedRunLine(2),
				})
			},
		)

		it('F18 a failed run whose report does not hold a closed case → that case refused', async () => {
			const root = await closedPackage()
			await standInRunner({ root, cases: [{ name: 'a', state: 'passed' }], exitCode: 1 })

			const run = await green({ root })

			expect(run).toEqual({
				exitCode: 1,
				lines: [fixture.UNEXPLAINED, fixture.failedRunLine(2)],
				added: refusals({ names: ['a', 'b'], reason: fixture.FAILED_REASON }),
			})
		})

		it('F19 the condition true under the throwing beforeAll → reported skipped, refused all the same', async () => {
			const root = await gatedCasesPackage()
			breakHook()

			const run = await green({ root })

			expect(run).toEqual({
				exitCode: 1,
				lines: [fixture.UNEXPLAINED, HOOK_LINE, fixture.failedRunLine(2)],
				added: refusals({ names: ['a', 'gated'], reason: fixture.FAILED_REASON }),
			})
		})

		it('F20 a closed case edited to it.skip → no receipt for it; the gates say what they said', async () => {
			const root = await closedPackage()
			writeFileSync(join(root, fixture.TEST_FILE), fixture.SKIPPED_PAIR_TEST)
			breakHook()

			const failed = await green({ root })
			mendHook()
			const gates = []
			for (const subcommand of ['green', 'red', 'green']) {
				await tdd({ root, argv: [subcommand] })
				const gate = await gateOf(root)
				gates.push(gate)
			}

			const hint =
				'the test station runs `dialecte tdd red`, the implement station `dialecte tdd green`'
			const tail = ['--    check  not run: an earlier step failed', 'gate --fast: failed at tdd']
			const last = ['--- last lines of tdd ---', EDITED_A]
			expect({ added: failed.added, line: failed.lines.at(-1), gates }).toEqual({
				added: refusals({ names: ['b'], reason: fixture.FAILED_REASON }),
				line: fixture.failedRunLine(1),
				gates: [
					{
						exitCode: 1,
						lines: [
							`FAIL  tdd  test code changed outside tdd red: ${fixture.TEST_FILE}`,
							...tail,
							...last,
							`test edited after red  ${fixture.TEST_FILE}::b`,
							hint,
						],
					},
					{
						exitCode: 1,
						lines: [
							'FAIL  tdd  2 of 2 case(s) of the change without a red receipt then a green one',
							...tail,
							...last,
							`red  ${fixture.TEST_FILE}::b`,
							`flag  ${fixture.TEST_FILE}::b  test code changed around it`,
							hint,
						],
					},
					{
						exitCode: 1,
						lines: [
							'FAIL  tdd  1 of 2 case(s) of the change without a red receipt then a green one',
							...tail,
							...last,
							`flag  ${fixture.TEST_FILE}::b  test code changed around it`,
							hint,
						],
					},
				],
			})
		})

		it('F21 pytest stopped by pytest.exit → the true skipif and the pytest.skip() left out, the other four refused', async () => {
			const root = createPythonPackage({
				committed: { [fixture.PYTEST_FILE]: fixture.PYTEST_TEXT },
			})
			writeFiles({ root, files: { [fixture.PYTEST_FILE]: `${fixture.PYTEST_TEXT}# edited\n` } })
			await tdd({ root, argv: ['red'] })
			vi.stubEnv(fixture.SWITCH_VARIABLE, '1')

			const run = await green({ root })

			expect({ ...run, lines: [run.lines[0], run.lines.at(-1)] }).toEqual({
				exitCode: 1,
				lines: [
					'tdd green: pytest ended with exit 3, which is not its exit for failed tests:',
					fixture.failedRunLine(4),
				],
				added: refusals({
					names: ['test_never_reached', 'test_stop', 'test_teardown_fails', 'test_xfail'],
					reason: fixture.FAILED_REASON,
				}),
			})
		})

		it('F22 node: a case that fails after t.skip(), beside a timer that throws → both refused', async () => {
			const root = createNodePackage({
				committed: { 'src/calc.ts': fixture.CALC_STUB },
				written: { [fixture.TEST_FILE]: fixture.SKIP_THEN_FAIL_TEST },
			})
			await tdd({ root, argv: ['red'] })
			writeFileSync(join(root, 'src/calc.ts'), fixture.CALC)
			await tdd({ root, argv: ['green'] })
			writeFileSync(join(root, 'src/calc.ts'), fixture.CALC.replace('value * 2', 'value * 3'))
			vi.stubEnv(fixture.SWITCH_VARIABLE, '1')

			const run = await green({ root })

			expect({ ...run, lines: [run.lines[0], run.lines.at(-1)] }).toEqual({
				exitCode: 1,
				lines: [fixture.NODE_UNEXPLAINED, fixture.failedRunLine(2)],
				added: refusals({ names: ['late', 'x'], reason: fixture.FAILED_REASON }),
			})
		})
	},
)
