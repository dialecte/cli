/**
 * An untargeted `tdd green` after a committed merge of the base also runs the test files that arrived with it: a case
 * that fails against the lot's change and passes on the base is refused, one that fails on both is named and not
 * counted, one that passes is counted. A file no runner takes here is named as not checked, and the help says what green
 * does not notice.
 */
import { MOVED_BASE_NOW } from '../../test/moved-base-lot.constants.ts'
import {
	arrivedViewOf,
	createMovedBaseLot,
	landOnMain,
	mergeMain,
} from '../../test/moved-base-lot.ts'
import { testFileOf } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { TDD_DEFINITION } from '../lib/command-map/definitions/tdd.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ARRIVED_BASE_FAILS =
	"arrived with the base and fails on the base too: not this lot's change, not counted"

const ARRIVED_BREAKS =
	"arrived with the base and fails against this lot's change (it passes on the base)"

const ARRIVED_ROUTE =
	"route: the lot's change breaks a test that arrived with the base, and that test is now the lot's to change: in a test-writer station edit each case to the lot's behaviour (a file that cannot run: its imports), record lot revised <file>::<case> \"<reason>\" for each (a file: lot revised <file>), run tdd red (each is recorded revised: a case the base holds owes no red), then tdd green"

const ARRIVED_SUMMARY =
	'; arrived with the base since {from}: {files} file(s), {passed} passed, {refused} refused, {baseFails} failing on the base too'

const STATUS_MAIN = testFileOf({
	name: 'status',
	from: './status.ts',
	calls: { one: "expect(status()).toBe('one')" },
})

const SUM = {
	'src/sum.ts': 'export function sum(a: number, b: number): number {\n\treturn a + b\n}\n',
	'src/sum.test.ts': testFileOf({
		name: 'sum',
		from: './sum.ts',
		calls: { adds: 'expect(sum(1, 2)).toBe(3)' },
	}),
}

const MARKER = testFileOf({
	name: 'existsSync',
	from: 'node:fs',
	calls: { marker: "expect(existsSync('MARKER')).toBe(true)" },
})

const THROWS = [
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('throws', () => { if (expect) throw new Error('the test itself') })",
	'})',
	'',
].join('\n')

const SKIPPED = [
	"import { describe, expect, it } from 'vitest'",
	"describe('add', () => {",
	"\tit('runs', () => { expect(1).toBe(1) })",
	"\tit.skip('waits', () => { expect(1).toBe(2) })",
	'})',
	'',
].join('\n')

/** A default config that leaves `src/excluded.test.ts` out; a second config alone holds `e2e/`. */
function vitestConfigOf(test: string): string {
	return `import { defineConfig } from 'vitest/config'\nexport default defineConfig({ test: ${test} })\n`
}

const PASSING = [
	"import { expect, it } from 'vitest'",
	"it('one', () => { expect(1).toBe(1) })",
	'',
].join('\n')

const NOT_OF_A_RUNNER =
	"not a test file of a known runner (no vitest config includes it, no node:test import); green did not check whether this lot's change caused it"

const OF_ANOTHER_CONFIG =
	"ran no case: the file belongs to vitest.e2e.config.ts, which the default config does not list (projects); green did not check whether this lot's change caused it"

const NOT_NOTICED = 'a case the lot stops from running is not noticed yet'

type Counts = { files: number; passed: number; refused: number; baseFails: number }

type Row = {
	title: string
	arrived: Record<string, string>
	/** What the command line names after `green`. */
	targets?: string[]
	exitCode: number
	lines: string[]
	/** The counts of the summary's arrived suffix; absent: no suffix. */
	counts?: Counts
}

const ROWS: Row[] = [
	{
		title: 'A1 a case that passes on the base and fails here, refused with the route',
		arrived: { 'src/status-main.test.ts': STATUS_MAIN },
		exitCode: 1,
		lines: [`refused  src/status-main.test.ts::add > one  ${ARRIVED_BREAKS}`, ARRIVED_ROUTE],
		counts: { files: 1, passed: 0, refused: 1, baseFails: 0 },
	},
	{
		title: 'A2 a case that passes, counted',
		arrived: SUM,
		exitCode: 0,
		lines: [],
		counts: { files: 1, passed: 1, refused: 0, baseFails: 0 },
	},
	{
		title: 'A3 an assertion that fails on the base too, named and not counted',
		arrived: { 'src/marker.test.ts': MARKER },
		exitCode: 0,
		lines: [`arrived  src/marker.test.ts::add > marker  ${ARRIVED_BASE_FAILS}`],
		counts: { files: 1, passed: 0, refused: 0, baseFails: 1 },
	},
	{
		title: 'A5 a targeted green, no arrived run',
		arrived: { 'src/status-main.test.ts': STATUS_MAIN },
		targets: ['src/status.test.ts'],
		exitCode: 0,
		lines: [],
	},
	{
		title: 'A8 a throw of the test itself on both trees, named and not counted',
		arrived: { 'src/throws-main.test.ts': THROWS },
		exitCode: 0,
		lines: [`arrived  src/throws-main.test.ts::add > throws  ${ARRIVED_BASE_FAILS}`],
		counts: { files: 1, passed: 0, refused: 0, baseFails: 1 },
	},
	{
		title: 'A9 a skipped case, counted nowhere',
		arrived: { 'src/skipped-main.test.ts': SKIPPED },
		exitCode: 0,
		lines: [],
		counts: { files: 1, passed: 1, refused: 0, baseFails: 0 },
	},
	{
		title: 'A15 a file the config leaves out, named and not counted',
		arrived: {
			'vitest.config.ts': vitestConfigOf(
				"{ include: ['src/**/*.test.ts'], exclude: ['src/excluded.test.ts'] }",
			),
			'src/excluded.test.ts': PASSING,
		},
		exitCode: 0,
		lines: [`outside  src/excluded.test.ts  ${NOT_OF_A_RUNNER}`],
		counts: { files: 1, passed: 0, refused: 0, baseFails: 0 },
	},
	{
		title: 'A16 a file of a second config alone, named and not counted',
		arrived: {
			'vitest.config.ts': vitestConfigOf("{ include: ['src/**/*.test.ts'] }"),
			'vitest.e2e.config.ts': vitestConfigOf("{ include: ['e2e/**/*.test.ts'] }"),
			'e2e/second.test.ts': PASSING,
		},
		exitCode: 0,
		lines: [`outside  e2e/second.test.ts  ${OF_ANOTHER_CONFIG}`],
		counts: { files: 1, passed: 0, refused: 0, baseFails: 0 },
	},
]

describe(
	'tdd green over the test files that arrived with the base',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each(ROWS)('$title', async (row) => {
			const { root, cut } = await createMovedBaseLot()
			landOnMain({ root, files: row.arrived })
			mergeMain({ root })
			const files = Object.keys(row.arrived).filter((file) => file.endsWith('.test.ts'))

			const answered = await runTdd({
				cwd: root,
				argv: ['green', ...(row.targets ?? [])],
				now: () => MOVED_BASE_NOW,
			})

			const ledger = readLedger(root)
			const recorded = 'failure' in ledger ? [ledger.failure] : ledger.entries
			const values = row.counts && {
				from: cut.slice(0, 12),
				files: String(row.counts.files),
				passed: String(row.counts.passed),
				refused: String(row.counts.refused),
				baseFails: String(row.counts.baseFails),
			}
			expect({
				exitCode: answered.exitCode,
				...arrivedViewOf({ output: answered.output, files, prefixes: row.lines }),
				receipts: files.filter((file) => JSON.stringify(recorded).includes(file)),
			}).toEqual({
				exitCode: row.exitCode,
				lines: row.lines,
				suffix: values ? fillMessage({ template: ARRIVED_SUMMARY, values }) : '',
				receipts: [],
			})
		})
	},
)

describe('tdd help on the arrived test files', () => {
	it('H1 the green note says a case the lot stops from running is not noticed yet', () => {
		const note = TDD_DEFINITION.entry.notes?.find((each) =>
			each.startsWith('green - runs every case'),
		)

		expect(note).toContain(NOT_NOTICED)
	})
})
