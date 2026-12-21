import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runGate } from './gate.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

const NOW = new Date('2026-12-20T12:00:00.000Z')

const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }

const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** The base's test file: one case, which passes. */
const BASE_TEST = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('base case', () => { expect(add(1, 2)).toBe(3) })",
	'',
].join('\n')

/** The lot's test file: the base case untouched, and a file-level import of the new helper. */
const LOT_TEST = `import { EXTRA } from '../test/extra.ts'\nvoid EXTRA\n${BASE_TEST}`

/** A second base test file, one passing case: changed by the lot, it depends on a helper the first file also imports. */
const SUB_TEST = [
	"import { expect, it } from 'vitest'",
	"it('sub case', () => { expect(1 - 1).toBe(0) })",
	'',
].join('\n')

const HELPER = 'test/extra.ts'

/** The two ways out of an unfrozen code helper only accepted or unchanged cases depend on. */
const ROUTE =
	'only accepted or unchanged cases depend on it, and those freeze data, never a code helper: tdd green and the gate refuse on it until it is frozen; move its code into the test file (or put it back as the base holds it), or in a running test-writer station run dialecte lot revised test/extra.ts "<reason>", then dialecte tdd red with no file named'

/** A package whose base holds the production and a test file, the lot adding a helper that the unchanged case's file imports. */
function unchangedPackage(): string {
	const root = createVitestPackage({
		dialecte: GATE_CONFIG,
		files: { 'src/add.ts': ADD, 'src/add.test.ts': BASE_TEST },
	})
	mkdirSync(join(root, 'test'))
	writeFileSync(join(root, 'test/extra.ts'), 'export const EXTRA = 1\n')
	writeFileSync(join(root, 'src/add.test.ts'), LOT_TEST)
	return root
}

describe(
	'a new helper only an unchanged case depends on',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a new helper only an unchanged case depends on -> tdd red prints its unfrozen line with both ways out', async () => {
			const root = unchangedPackage()

			const red = await runTdd({ cwd: root, argv: ['red'], now: () => NOW })

			expect(red).toEqual({
				exitCode: 0,
				output: `unchanged  src/add.test.ts::base case\nunfrozen  ${HELPER}  ${ROUTE}\ntdd red: 0 red, 1 unchanged, 0 kept, 0 accepted, 0 revised, 0 refused; frozen: src/add.test.ts`,
			})
		})

		it("the same lot -> tdd status shows the helper's note on the case line", async () => {
			const root = unchangedPackage()
			await runTdd({ cwd: root, argv: ['red'], now: () => NOW })

			const status = await runTdd({ cwd: root, argv: ['status'], now: () => NOW })

			expect(status).toEqual({
				exitCode: 0,
				output: `unchanged  src/add.test.ts::base case  helper ${HELPER}: ${ROUTE}\ntest code changed outside tdd red: ${HELPER}`,
			})
		})

		it("the same lot -> the gate's tdd step names the helper's route once", async () => {
			const root = unchangedPackage()
			await runTdd({ cwd: root, argv: ['red'], now: () => NOW })

			// the gate's hygiene step wants the new files declared
			const gate = await runGate({ cwd: root, argv: ['--declare', 'src/', '--declare', 'test/'] })

			expect(gate.exitCode).toBe(1)
			expect(gate.output.split('\n')).toEqual([
				'ok    hygiene  no hygiene baseline (worktree not made by `dialecte worktree add`): the stash is not compared',
				`FAIL  tdd  test code changed outside tdd red: ${HELPER}`,
				'--    check  not run: an earlier step failed',
				'gate --fast: failed at tdd',
				'--- last lines of tdd ---',
				`helper ${HELPER}: ${ROUTE}`,
				'the test station runs `dialecte tdd red`, the implement station `dialecte tdd green`',
			])
		})

		it('the same lot -> tdd green refuses with its line, then the conditional pointer to tdd status', async () => {
			const root = unchangedPackage()
			await runTdd({ cwd: root, argv: ['red'], now: () => NOW })

			const green = await runTdd({ cwd: root, argv: ['green'], now: () => NOW })

			expect(green).toEqual({
				exitCode: 1,
				output: `tdd green: test code changed since the last red run: ${HELPER} - tests are frozen after red; go back to the test station\nif only accepted or unchanged cases depend on such a helper, no red freezes it on its own: dialecte tdd status names its route`,
			})
		})

		it('a helper a dependent outside a targeted red also imports -> not named, the one only the run depends on is', async () => {
			const root = createVitestPackage({
				dialecte: GATE_CONFIG,
				files: { 'src/add.ts': ADD, 'src/add.test.ts': BASE_TEST, 'src/sub.test.ts': SUB_TEST },
			})
			mkdirSync(join(root, 'test'))
			writeFileSync(join(root, 'test/extra.ts'), 'export const EXTRA = 1\n')
			writeFileSync(join(root, 'test/shared.ts'), 'export const SHARED = 1\n')
			writeFileSync(
				join(root, 'src/add.test.ts'),
				`import { SHARED } from '../test/shared.ts'\n${LOT_TEST}void SHARED\n`,
			)
			writeFileSync(
				join(root, 'src/sub.test.ts'),
				`import { SHARED } from '../test/shared.ts'\nvoid SHARED\n${SUB_TEST}`,
			)

			const red = await runTdd({ cwd: root, argv: ['red', 'src/add.test.ts'], now: () => NOW })

			const lines = red.output.split('\n')
			expect(lines).toContain(`unfrozen  ${HELPER}  ${ROUTE}`)
			expect(lines.some((line) => line.startsWith('unfrozen  test/shared.ts  only accepted'))).toBe(
				false,
			)
		})
	},
)
