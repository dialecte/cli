/**
 * `lot accept` and `lot moved` in a package whose cases run in a vitest project (`unit`): the entries a move stores
 * are written without the project suffix, and the chain still reads them in the project of the case it starts from:
 * an accept travels to `C [unit]`, a red of `A [unit]` stays owed through an unsuffixed hop, and a loop through
 * unsuffixed hops is found.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotCommand } from '../../test/lot-command.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	acceptOnEvidence,
	createLotVitestPackage,
	lotVerbIn,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { checkTddReceipts } from '../lib/tdd/check-tdd-receipts.ts'
import { GREEN_BALANCE_REASONS } from '../lib/tdd/green-books.constants.ts'
import { ACCEPT_REASON_PREFIXES } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotMovedEntry } from '../lib/tdd/tdd.types.ts'

const NOW = new Date('2026-12-25T12:00:00.000Z')
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const UNIT_CONFIG = [
	"import { defineConfig } from 'vitest/config'",
	"export default defineConfig({ test: { projects: [{ test: { name: 'unit', include: ['src/**/*.test.ts'] } }] } })",
	'',
].join('\n')
const GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }
const A_CALL = 'expect(add(1, 2)).toBe(3)'
const Y_CALL = 'expect(add(2, 2)).toBe(4)'
const A_PLAIN = 'src/a.test.ts::add > one plus two → three'
const C_PLAIN = 'src/c.test.ts::add > one plus two → three'
const ACCEPT_REASON = 'the base sums right already'
const MOVE_REASON = 'a split'

/** A test file whose `describe('add')` holds the cases `cases` (title, call). */
function testText(cases: Array<{ title: string; call: string }>): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		...cases.map(({ title, call }) => `\tit('${title}', () => { ${call} })`),
		'})',
		'',
	].join('\n')
}

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

/** The case lines of a red run, each as its kind, its label and its detail. */
function verdictsOf(output: string): Array<{ kind: string; label: string; detail: string }> {
	return output
		.split('\n')
		.filter((line) => /^(red|refused|green|kept|revised|accepted|unchanged) /.test(line))
		.flatMap((line) => {
			const parsed = /^(\S+)\s+(.+?) {2}(.*)$/.exec(line)
			return parsed ? [{ kind: parsed[1], label: parsed[2], detail: parsed[3] }] : []
		})
}

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'a case of a vitest project moved with entries written without a suffix',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('`lot accept` of `A [unit]`, `lot moved A C` written without a suffix → `C [unit]` counts the accept', async () => {
			const { root } = createLotVitestPackage({
				dialecte: GATE_CONFIG,
				files: { 'src/add.ts': DONE, 'vitest.config.ts': UNIT_CONFIG },
			})
			writeFiles({
				root,
				files: { 'src/a.test.ts': testText([{ title: 'one plus two → three', call: A_CALL }]) },
			})
			await tdd({ cwd: root, argv: ['red'] })
			await acceptOnEvidence({
				root,
				testCase: `${A_PLAIN} [unit]`,
				reason: ACCEPT_REASON,
				now: NOW,
			})
			await tdd({ cwd: root, argv: ['red'] })
			rmSync(join(root, 'src/a.test.ts'))
			writeFiles({
				root,
				files: { 'src/c.test.ts': testText([{ title: 'one plus two → three', call: A_CALL }]) },
			})
			await lotVerbIn({ root, argv: ['moved', A_PLAIN, C_PLAIN, MOVE_REASON], now: NOW })

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect(verdictsOf(red.output)).toEqual([
				{
					kind: 'accepted',
					label: `${C_PLAIN} [unit]`,
					detail: `${ACCEPT_REASON_PREFIXES.base}${ACCEPT_REASON}`,
				},
			])
		})

		it('a red of `A [unit]` with an unsuffixed entry A->C, C not holding the moved case → the entry is in use, no unused moved entry line, and the red of A [unit] stays owed', async () => {
			const { root } = createLotVitestPackage({
				dialecte: GATE_CONFIG,
				files: { 'src/add.ts': STUB, 'vitest.config.ts': UNIT_CONFIG },
			})
			writeFiles({
				root,
				files: { 'src/a.test.ts': testText([{ title: 'one plus two → three', call: A_CALL }]) },
			})
			await tdd({ cwd: root, argv: ['red'] })
			writeFiles({
				root,
				files: {
					'src/a.test.ts': testText([{ title: 'two plus two → four', call: Y_CALL }]),
					'src/c.test.ts': testText([
						{ title: 'five plus five → ten', call: 'expect(add(5, 5)).toBe(10)' },
					]),
					'.dialecte/lot.json': JSON.stringify({
						moved: [{ from: A_PLAIN, to: C_PLAIN, reason: MOVE_REASON }],
					}),
				},
			})
			await tdd({ cwd: root, argv: ['red'] })

			const check = await checkTddReceipts({
				root,
				packageJson: readPackageJson(root),
				measureLot: true,
			})

			writeFileSync(join(root, 'src/add.ts'), DONE)
			const green = await tdd({ cwd: root, argv: ['green'] })

			expect({
				unused: [...(check.lines ?? []), ...(check.details ?? [])].filter((line) =>
					line.includes('unused moved entry'),
				),
				owed: green.output.split('\n').filter((line) => line.includes(`${A_PLAIN} [unit]`)),
			}).toEqual({
				unused: [],
				owed: [`refused  ${A_PLAIN} [unit]  ${GREEN_BALANCE_REASONS.leftFile}`],
			})
		})

		it('`lot moved C A`, entries A->B and B->C stored without a suffix, the cases of project unit → refused as a loop naming the hop A->B', async () => {
			const { root } = createLotVitestPackage({
				dialecte: GATE_CONFIG,
				files: { 'src/add.ts': DONE, 'vitest.config.ts': UNIT_CONFIG },
			})
			const b = 'src/a.test.ts::add > two plus two → four'
			const c = 'src/a.test.ts::add > three plus three → six'
			const a = 'src/a.test.ts::add > one plus two → three'
			const declared: LotMovedEntry[] = [
				{ from: a, to: b, reason: MOVE_REASON },
				{ from: b, to: c, reason: MOVE_REASON },
			]
			writeFiles({
				root,
				files: {
					'src/a.test.ts': testText([
						{ title: 'one plus two → three', call: A_CALL },
						{ title: 'two plus two → four', call: Y_CALL },
						{ title: 'three plus three → six', call: 'expect(add(3, 3)).toBe(6)' },
					]),
				},
			})
			writeFileSync(join(root, '.dialecte/lot.json'), JSON.stringify({ moved: declared }))

			const result = await lotCommand({ cwd: root, argv: ['moved', c, a, MOVE_REASON], now: NOW })

			expect({
				exitCode: result.exitCode,
				output: result.output,
				moved: JSON.parse(readFileSync(join(root, '.dialecte/lot.json'), 'utf8')).moved,
			}).toEqual({
				exitCode: 2,
				output: `lot: moved ${JSON.stringify(c)} to ${JSON.stringify(a)} closes a loop through the moves already declared; drop one hop first: lot moved --remove ${JSON.stringify(a)} ${JSON.stringify(b)}`,
				moved: declared,
			})
		})
	},
)
