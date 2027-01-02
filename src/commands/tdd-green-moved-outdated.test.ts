/**
 * `tdd green` of a test file moved with its bytes whose case holds an outdated red of its own: the red was taken while
 * the file was edited, so green reads the base's proof and never the outdated red.
 */
import { renameSync } from 'node:fs'
import { join } from 'node:path'

import { caseLineOf, receiptsOfCase, statusLineOf } from '../../test/red-b-lot-lines.ts'
import {
	HELPER_FILE,
	HELPER_TOTAL_THREE,
	RED_B_GATE_CONFIG,
	SUM_FILE,
	SUM_RIGHT,
} from '../../test/red-b-lot.constants.ts'
import { greenAtStep, redAtStep } from '../../test/red-b-outdated.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

// the lots stub XDG_STATE_HOME and git's config into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const BASE_TEST_FILE = 'src/total.test.ts'
const MOVED_TEST_FILE = 'src/total-moved.test.ts'
const SIBLING_TEST_FILE = 'src/double.test.ts'
const MOVED_CASE_ID = `${MOVED_TEST_FILE}::total > adds two numbers`
const DOUBLE_FILE = 'src/double.ts'
const DOUBLE_STUB =
	"export function double(value: number): number {\n\tthrow new Error('not implemented: double')\n}\n"
const DOUBLE_DONE = 'export function double(value: number): number {\n\treturn value * 2\n}\n'
/** The helper at other contents, its total still 3: the moved case passes with each. */
const HELPER_AT_RED = 'export function expectedTotal(): number {\n\treturn 2 + 1\n}\n'
const HELPER_AT_SIBLING = 'export function expectedTotal(): number {\n\treturn 1 + 2\n}\n'

/** The moved file's text: the first operand is a value its case reads, outside its test call. */
function totalTestText(first: number): string {
	return [
		"import { sum } from './sum.ts'",
		"import { expectedTotal } from '../test/sum-expect.ts'",
		"import { describe, expect, it } from 'vitest'",
		`const FIRST = ${first}`,
		"describe('total', () => {",
		"\tit('adds two numbers', () => { expect(sum(FIRST, 2)).toBe(expectedTotal()) })",
		'})',
		'',
	].join('\n')
}

const SIBLING_TEXT = [
	"import { double } from './double.ts'",
	"import { expectedTotal } from '../test/sum-expect.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('double', () => {",
	"\tit('doubles the total', () => { expect(double(3)).toBe(expectedTotal() * 2) })",
	'})',
	'',
].join('\n')

describe(
	'tdd green: a moved file whose own red is outdated',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('red while edited, its helper frozen later by a sibling, the edit undone → green says unchanged, never outdated', async () => {
			const { root } = createLotVitestPackage({
				dialecte: RED_B_GATE_CONFIG,
				files: {
					[SUM_FILE]: SUM_RIGHT,
					[HELPER_FILE]: HELPER_TOTAL_THREE,
					[BASE_TEST_FILE]: totalTestText(1),
				},
			})
			renameSync(join(root, BASE_TEST_FILE), join(root, MOVED_TEST_FILE))
			writeFiles({
				root,
				files: { [MOVED_TEST_FILE]: totalTestText(5), [HELPER_FILE]: HELPER_AT_RED },
			})
			const edited = await redAtStep({ root, step: 1 })

			writeFiles({
				root,
				files: {
					[MOVED_TEST_FILE]: totalTestText(1),
					[HELPER_FILE]: HELPER_AT_SIBLING,
					[DOUBLE_FILE]: DOUBLE_STUB,
					[SIBLING_TEST_FILE]: SIBLING_TEXT,
				},
			})
			const sibling = await redAtStep({ root, step: 2 })

			writeFiles({ root, files: { [DOUBLE_FILE]: DOUBLE_DONE } })
			const green = await greenAtStep({ root, step: 3 })

			expect({
				reds: [edited.exitCode, sibling.exitCode],
				line: caseLineOf({ output: green.output, id: MOVED_CASE_ID }),
				receipts: receiptsOfCase({ root, id: MOVED_CASE_ID }).map(({ kind }) => kind),
				exitCode: green.exitCode,
			}).toEqual({
				reds: [0, 0],
				line: statusLineOf({ label: 'unchanged', id: MOVED_CASE_ID }),
				receipts: ['red', 'unchanged'],
				exitCode: 0,
			})
		})
	},
)
