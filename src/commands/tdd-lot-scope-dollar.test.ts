/**
 * A mechanical sweep of a file whose tables are `$`-titled is one `lot revised <file>` and one `tdd red`:
 * its rows are cases of the base, so they read `revised`, not refused "passes on the base too".
 */
import { writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage, reviseInStation } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-10-30T12:00:00.000Z')

const REASON = 'every table callback is async now'

const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }

const ADD = 'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** The add test: one `$label` table of two rows, its callback `callback`. */
function tableTest(params: { callback: string; extraRows?: string[] }): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		'\tit.each([',
		"\t\t{ label: 'one plus two', left: 1, right: 2, total: 3 },",
		"\t\t{ label: 'two plus two', left: 2, right: 2, total: 4 },",
		...(params.extraRows ?? []),
		`\t])('$label', ${params.callback})`,
		'})',
		'',
	].join('\n')
}

const BASE_TEST = tableTest({
	callback: '({ left, right, total }) => { expect(add(left, right)).toBe(total) }',
})

const SWEPT_TEST = tableTest({
	extraRows: ["\t\t{ label: 'three plus two', left: 3, right: 2, total: 5 },"],
	callback:
		'async ({ left, right, total }) => { await Promise.resolve(); expect(add(left, right)).toBe(total) }',
})

/** The lines of an output that report a case. */
function caseLines(output: string): string[] {
	return output
		.split('\n')
		.filter((line) => /^(red|refused|green|unchanged|kept|accepted|revised) /.test(line))
}

describe(
	'tdd red over a swept $-titled table under a revised file entry',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('lot revised <file> then tdd red → every row reads revised with the reason, a row added with a new label is still refused, no accept', async () => {
			const { root, lot } = createLotVitestPackage({
				dialecte: GATE_CONFIG,
				files: { 'src/add.ts': ADD, 'src/add.test.ts': BASE_TEST },
			})
			writeFiles({ root, files: { 'src/add.test.ts': SWEPT_TEST } })
			await reviseInStation({
				root,
				lot,
				entries: [{ case: 'src/add.test.ts', reason: REASON }],
			})

			const red = await runTdd({ cwd: root, argv: ['red'], now: () => NOW })

			expect({ exitCode: red.exitCode, lines: caseLines(red.output) }).toEqual({
				exitCode: 1,
				lines: [
					`revised  src/add.test.ts::add > 'one plus two'  ${REASON}  passes on the base too`,
					`revised  src/add.test.ts::add > 'two plus two'  ${REASON}  passes on the base too`,
					expect.stringMatching(/^refused {2}src\/add\.test\.ts::add > 'three plus two' {2}/),
				],
			})
		})
	},
)
