/**
 * The gate's tdd step on a closed case whose last run at its test file refused it: it fails, but for
 * `nothing in production changed since red`, which the case passed.
 */
import { mkdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { rebuiltLot } from '../../test/carry-tdd-workspace.ts'
import { ADD_TEST, IMPLEMENTED, STUB } from '../../test/hook-tdd-package.constants.ts'
import { tdd } from '../../test/hook-tdd-package.ts'
import { countRuns, countingStep, createCounter } from '../../test/scratch-checks.ts'
import { createScratchRepository, writeFiles } from '../../test/scratch-repository.ts'
import { VITEST_FOLDER } from '../../test/scratch-vitest-package.constants.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { personAcceptIn } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'

const REFACTORED =
	'export function add(left: number, right: number): number {\n\treturn right + left\n}\n'
const BROKEN =
	'export function add(left: number, right: number): number {\n\treturn left - right\n}\n'
/** Fails the first case of `BASE_TEST` on its assertion, production untouched. */
const FAIL_VARIABLE = 'GATE_TDD_REFUSED_FAIL'
/** Fails the first case of `BASE_TEST` on an error of its own, outside any assertion. */
const THROW_VARIABLE = 'GATE_TDD_REFUSED_THROW'
const BASE_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	`it('one plus two → three', () => { if (process.env.${THROW_VARIABLE}) throw new Error('boom'); expect(process.env.${FAIL_VARIABLE} ? 0 : add(1, 2)).toBe(3) })`,
	'',
].join('\n')
const CASE = 'src/add.test.ts::one plus two → three'
const GREEN_AGAIN_LINE = 'run `dialecte tdd green` again'
const PASSED_LINE = 'ok    tdd  1 case(s) of the change: 1 red then green'

/** The whole-branch base line `--full` and `--release` print under the step. */
const BASE_LINE = '        tdd base: * (lot base main)'

/** The first line of the failure for `count` cases refused at their last run. */
function refusedReason(count: number): string {
	return `FAIL  tdd  ${count} case(s) of the change refused at their last run`
}

function refusedLine(label: string): string {
	return `refused  ${label}  its last run refused`
}

/** The declared `check` step, not run after the failed tdd step. */
const NOT_RUN_LINE = '--    check  not run: an earlier step failed'

/** The lines `--full` and `--release` print around the `not run` line. */
const MODE_LINES: Record<string, { before: string[]; after: string[] }> = {
	'--fast': { before: [], after: [] },
	'--full': {
		before: [BASE_LINE],
		after: ['skip  type-narrowing  no npm script "type-narrowing"'],
	},
	'--release': { before: [BASE_LINE], after: [] },
}

/** The lines of a `gate` run in mode `mode` from its tdd step on, one case `label` refused. */
function oneRefusedLines(params: { mode: string; label: string }): string[] {
	const around = MODE_LINES[params.mode] ?? { before: [], after: [] }
	return [
		refusedReason(1),
		...around.before,
		NOT_RUN_LINE,
		...around.after,
		`gate ${params.mode}: failed at tdd`,
		'--- last lines of tdd ---',
		refusedLine(params.label),
		GREEN_AGAIN_LINE,
	]
}

/** The output from the tdd step's line on, the commit of the `tdd base:` line masked. */
function fromTddStep(output: string): string[] {
	const lines = output.split('\n')
	const start = lines.findIndex((line) => /^(ok|FAIL) +tdd /.test(line))
	return lines.slice(start).map((line) => line.replace(/tdd base: [0-9a-f]+/, 'tdd base: *'))
}

function tddLineOf(output: string): string | undefined {
	return output.split('\n').find((line) => /^(ok|FAIL|skip) +tdd /.test(line))
}

/** A vitest package on main holding `files`, every gate list running one counting step. */
function gatedPackage(files: Record<string, string> = {}): { root: string; counter: string } {
	const counter = createCounter()
	const check: GateStep = countingStep({ counter, name: 'check' })
	const root = createVitestPackage({
		dialecte: { gate: { fast: [check], full: [check], release: [check] } },
		files,
	})
	return { root, counter }
}

/** The red then the green of one case, nothing staged: `gate --fast` judges the index too. */
async function redThenGreen(root: string): Promise<void> {
	writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': ADD_TEST } })
	await tdd({ root, argv: ['red'] })
	writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
	await tdd({ root, argv: ['green'] })
}

/** A case red then green, then refused by `tdd green` on broken production. */
async function greenThenRefused(): Promise<{ root: string; counter: string }> {
	const scratch = gatedPackage()
	await redThenGreen(scratch.root)
	writeFileSync(join(scratch.root, 'src/add.ts'), BROKEN)
	await tdd({ root: scratch.root, argv: ['green'] })
	return scratch
}

/** A base case frozen as `unchanged` by a red, its test file edited outside the case. */
async function unchangedCase(): Promise<{ root: string; counter: string }> {
	const scratch = gatedPackage({ 'src/add.ts': IMPLEMENTED, 'src/add.test.ts': BASE_TEST })
	writeFiles({ root: scratch.root, files: { 'src/add.test.ts': `${BASE_TEST}// edited\n` } })
	await tdd({ root: scratch.root, argv: ['red'] })
	return scratch
}

async function redRefusedCase(): Promise<{ root: string; counter: string }> {
	const scratch = await unchangedCase()
	vi.stubEnv(THROW_VARIABLE, '1')
	await tdd({ root: scratch.root, argv: ['red'] })
	vi.unstubAllEnvs()
	return scratch
}

function gate(params: { root: string; mode: string }): Promise<CommandResult> {
	return runGate({ cwd: params.root, argv: [params.mode] })
}

afterEach(() => {
	vi.unstubAllEnvs()
})

describe('gate: a case refused at its last run', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('two accepted cases refused by tdd green on broken production → gate --fast fails tdd naming both, no later step', async () => {
		const zero = "it('zero plus zero → zero', () => { expect(add(0, 0)).toBe(0) })\n"
		const head = "import { add } from './add.ts'\nimport { expect, it } from 'vitest'\n"
		const first = "it('two plus two → four', () => { expect(add(2, 2)).toBe(4) })\n"
		const second = "it('three plus three → six', () => { expect(add(3, 3)).toBe(6) })\n"
		const counter = createCounter()
		const check: GateStep = countingStep({ counter, name: 'check' })
		const lot = await rebuiltLot({
			committed: {
				'package.json': `${JSON.stringify({
					name: 'demo',
					type: 'module',
					devDependencies: { vitest: '^4.1.8' },
					dialecte: { gate: { fast: [check], full: [check], hook: [check] } },
				})}\n`,
				'src/add.ts': IMPLEMENTED,
				'src/add.test.ts': `${head}${zero}`,
			},
			source: { canned: true },
			rebuilt: {},
			from: false,
		})
		const root = lot.worktree
		writeFiles({ root, files: { 'src/add.test.ts': `${head}${zero}${first}${second}` } })
		const labels = [
			'src/add.test.ts::two plus two → four',
			'src/add.test.ts::three plus three → six',
		]
		const accepts = [
			await personAcceptIn({ lot, testCase: labels[0] as string, reason: 'add answers it' }),
			await personAcceptIn({ lot, testCase: labels[1] as string, reason: 'add answers it' }),
		]
		await tdd({ root, argv: ['red'] })
		writeFileSync(join(root, 'src/add.ts'), BROKEN)
		await tdd({ root, argv: ['green'] })

		const result = await gate({ root, mode: '--fast' })

		expect({
			accepts,
			exitCode: result.exitCode,
			lines: fromTddStep(result.output),
			runs: countRuns(counter),
		}).toEqual({
			accepts: [0, 0],
			exitCode: 1,
			lines: [
				refusedReason(2),
				...labels.map(
					(label) =>
						`        accepted  ${label}  add answers it  accepted by person-a without evidence`,
				),
				NOT_RUN_LINE,
				'forecast: unknown',
				'! main: forecast unknown: origin/main does not resolve',
				'design not required',
				'gate --fast: failed at tdd',
				'--- last lines of tdd ---',
				...labels.map(refusedLine),
				GREEN_AGAIN_LINE,
			],
			runs: 0,
		})
	})

	it.each(['--fast', '--full', '--release'])(
		'a case red then green, then refused by tdd green → gate %s fails tdd naming it, no later step',
		async (mode) => {
			const { root, counter } = await greenThenRefused()

			const result = await gate({ root, mode })

			expect({
				exitCode: result.exitCode,
				lines: fromTddStep(result.output),
				runs: countRuns(counter),
			}).toEqual({
				exitCode: 1,
				lines: oneRefusedLines({ mode, label: CASE }),
				runs: 0,
			})
		},
	)

	it('the refused case, production fixed with no new run → gate --fast still fails tdd', async () => {
		const { root } = await greenThenRefused()
		writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)

		const result = await gate({ root, mode: '--fast' })

		expect({ exitCode: result.exitCode, lines: fromTddStep(result.output) }).toEqual({
			exitCode: 1,
			lines: oneRefusedLines({ mode: '--fast', label: CASE }),
		})
	})

	it('the refused case, production fixed, then tdd green → gate --fast passes tdd with its note', async () => {
		const { root } = await greenThenRefused()
		writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
		await tdd({ root, argv: ['green'] })

		const result = await gate({ root, mode: '--fast' })

		expect({ exitCode: result.exitCode, tdd: tddLineOf(result.output) }).toEqual({
			exitCode: 0,
			tdd: PASSED_LINE,
		})
	})

	it.each([
		{ label: 'the case still passing', production: REFACTORED },
		{ label: 'the case now failing', production: BROKEN },
	])(
		'a case green, then production changed with no run, $label → gate --fast passes tdd',
		async ({ production }) => {
			const { root } = gatedPackage()
			await redThenGreen(root)
			writeFileSync(join(root, 'src/add.ts'), production)

			const result = await gate({ root, mode: '--fast' })

			expect({ exitCode: result.exitCode, tdd: tddLineOf(result.output) }).toEqual({
				exitCode: 0,
				tdd: PASSED_LINE,
			})
		},
	)

	it('an unchanged case refused by tdd red on an error of its own → gate --fast fails tdd naming it', async () => {
		const { root } = await redRefusedCase()

		const result = await gate({ root, mode: '--fast' })

		expect({ exitCode: result.exitCode, lines: fromTddStep(result.output) }).toEqual({
			exitCode: 1,
			lines: oneRefusedLines({ mode: '--fast', label: CASE }),
		})
	})

	it('that case, the error gone, tdd red keeping it → gate --fast still fails; tdd green → passes', async () => {
		const { root } = await redRefusedCase()
		await tdd({ root, argv: ['red'] })

		const kept = await gate({ root, mode: '--fast' })
		await tdd({ root, argv: ['green'] })
		const cleared = await gate({ root, mode: '--fast' })

		expect({
			kept: fromTddStep(kept.output),
			cleared: { exitCode: cleared.exitCode, tdd: tddLineOf(cleared.output) },
		}).toEqual({
			kept: oneRefusedLines({ mode: '--fast', label: CASE }),
			cleared: { exitCode: 0, tdd: 'ok    tdd  1 case(s) of the change: 1 unchanged' },
		})
	})

	it('a case of a test file moved with its bytes, refused by tdd green → gate --fast fails tdd naming it', async () => {
		const { root } = gatedPackage({ 'src/add.ts': IMPLEMENTED, 'src/add.test.ts': BASE_TEST })
		renameSync(join(root, 'src/add.test.ts'), join(root, 'src/sum.test.ts'))
		vi.stubEnv(FAIL_VARIABLE, '1')
		await tdd({ root, argv: ['green'] })
		vi.unstubAllEnvs()

		const result = await gate({ root, mode: '--fast' })

		expect({ exitCode: result.exitCode, lines: fromTddStep(result.output) }).toEqual({
			exitCode: 1,
			lines: oneRefusedLines({ mode: '--fast', label: 'src/sum.test.ts::one plus two → three' }),
		})
	})

	it('a passing case refused nothing in production changed since red → gate --fast passes tdd', async () => {
		const check: GateStep = countingStep({ counter: createCounter(), name: 'check' })
		const here = 'export const here = 1\n'
		const repository = createScratchRepository({
			'.gitignore': 'node_modules\n',
			'packages/a/add.ts': STUB,
			'packages/b/package.json': `${JSON.stringify({
				name: 'b',
				type: 'module',
				devDependencies: { vitest: '^4.1.8' },
				dialecte: { gate: { fast: [check], full: [check] } },
			})}\n`,
			'packages/b/src/here.ts': here,
		})
		const root = join(repository, 'packages/b')
		mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true })
		symlinkSync(VITEST_FOLDER, join(root, 'node_modules', 'vitest'))
		symlinkSync(join('..', 'vitest', 'vitest.mjs'), join(root, 'node_modules', '.bin', 'vitest'))
		const addTest = ADD_TEST.replace("'./add.ts'", "'../../a/add.ts'")
		writeFiles({ root, files: { 'src/add.test.ts': addTest } })
		await tdd({ root, argv: ['red'] })
		writeFiles({ root: repository, files: { 'packages/a/add.ts': IMPLEMENTED } })
		writeFiles({ root, files: { 'src/here.ts': `${here}export const there = 2\n` } })
		const proven = await tdd({ root, argv: ['green'] })
		writeFiles({ root, files: { 'src/here.ts': here } })
		const refused = await tdd({ root, argv: ['green'] })

		const result = await gate({ root, mode: '--fast' })

		expect({
			proven: proven.exitCode,
			refusedFor: refused.output.includes('nothing in production changed since red'),
			exitCode: result.exitCode,
			tdd: tddLineOf(result.output),
		}).toEqual({ proven: 0, refusedFor: true, exitCode: 0, tdd: PASSED_LINE })
	})
})
