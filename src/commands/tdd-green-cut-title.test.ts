/**
 * `tdd green` of a case with no receipt, in a file whose ledger holds reds under a cut title of it (STP-1 R-5, R-6, R-7):
 * a counted red under a cut form of the name is named with its whole id and the route (`lot moved`, `tdd red`,
 * `tdd green`), quotes folded on both names; a red under a plain substring name, a cut case whose reds are rolled back
 * and a case with no red under any cut title get the bare refusal.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { ledgerPath, readLedger } from '../lib/tdd/tdd-files.ts'
import { NO_RED_RECEIPT } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-12-24T12:00:00.000Z')
const FILE = 'src/ws.test.ts'
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
/** One case whose title the environment names: the call text never changes, only the name the run reports. */
const TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('writerStateOf', () => {",
	"\tit(process.env.CUT_CASE_TITLE ?? 'unset', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')

/** The 0740 WS-5 pair: the whole title and the one vitest cut at its threshold. */
const WHOLE = "'WS-5 alive, no start recorded -> unconfirmed'"
const CUT = "'WS-5 alive, no start recorded -> unco…'"
const CUT_LONGER = "'WS-5 alive, no start recorded -> unconf…'"
const CUT_CURLY = '\u2018WS-5 alive, no start recorded -> unco…\u2019'
const PLAIN_SUBSTRING = 'WS-5 alive'
const UNRELATED = "'another case entirely'"

/** What a row does: the reds it records (one run each, under that title), then the whole title's green. */
type Row = {
	title: string
	/** The titles the case is reported under at each red run, in order. */
	reds: string[]
	/** The reds' receipts are flagged `rollback` before the green. */
	rollback?: true
	/** Which red titles the refusal of the whole case must route (`lot moved <cut> <whole>`, then `tdd red`, then `tdd green`). */
	routed: boolean[]
}

function labelOf(title: string): string {
	return `${FILE}::writerStateOf > ${title}`
}

/** The package, one red run per title (the stub production), then the production done and the whole title's `tdd green`. */
async function greenAfter(row: Row): Promise<string> {
	const root = createVitestPackage({
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({ root, files: { 'src/add.ts': STUB, [FILE]: TEST_TEXT } })
	for (const title of row.reds) {
		vi.stubEnv('CUT_CASE_TITLE', title)
		await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
	}
	if (row.rollback) flagRollback(root)
	writeFileSync(join(root, 'src/add.ts'), DONE)
	vi.stubEnv('CUT_CASE_TITLE', WHOLE)
	return (await runTdd({ cwd: root, argv: ['green'], now: () => NOW })).output
}

/** Every red receipt of the ledger flagged `rollback`, as a red at production put back is flagged (a rolled-back red). */
function flagRollback(root: string): void {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const entries = ledger.entries.map((entry) =>
		entry.kind === 'red'
			? { ...entry, flags: [...(entry.flags ?? []), 'rollback' as const] }
			: entry,
	)
	writeFileSync(ledgerPath(root), JSON.stringify({ ...ledger, entries }))
}

/** The lines of the whole case's refusal: its line, to the next status line or the summary line. */
function blockOf(output: string): string[] {
	const lines = output.split('\n')
	const start = lines.findIndex((line) => line.startsWith(`refused  ${labelOf(WHOLE)}  `))
	if (start === -1) return []
	const length = lines
		.slice(start + 1)
		.findIndex(
			(line) => /^(refused|green|red|unchanged) /.test(line) || line.startsWith('tdd green:'),
		)
	return length === -1 ? lines.slice(start) : lines.slice(start, start + 1 + length)
}

/**
 * The line of the block holding the pair's `lot moved <cut> <whole> "<reason>"` when `tdd red`, then `tdd green` (not
 * the summary line's `tdd green:`) follow it in order; -1 when it is not so.
 */
function routeLineOf(params: { block: string[]; cut: string }): number {
	const moved = `lot moved ${shellWord(labelOf(params.cut))} ${shellWord(labelOf(WHOLE))} "<reason>"`
	const line = params.block.findIndex((candidate) => candidate.includes(moved))
	if (line === -1) return -1
	const first = params.block[line]
	const text = [
		first.slice(first.indexOf(moved) + moved.length),
		...params.block.slice(line + 1),
	].join('\n')
	return /tdd red[\s\S]*tdd green(?!:)/.test(text) ? line : -1
}

const ROWS: Row[] = [
	{
		title:
			'R-5: a counted red under the cut title of the case → refused naming the cut id, the whole id and the route',
		reds: [CUT],
		routed: [true],
	},
	{
		title:
			'R-5: the red recorded under curly quotes, the case under straight ones → the quotes folded, the pair named',
		reds: [CUT_CURLY],
		routed: [true],
	},
	{
		title: 'R-5: two cut titles of the case, a red under each → one route line per pair',
		reds: [CUT, CUT_LONGER],
		routed: [true, true],
	},
	{
		title: 'R-5: no red under any title → the bare no red receipt refusal',
		reds: [],
		routed: [],
	},
	{
		title: 'R-5: a red under a title that is no cut of the case → the bare no red receipt refusal',
		reds: [UNRELATED],
		routed: [false],
	},
	{
		title:
			'R-6: a red under a plain substring name of the case, no cut separator → the bare no red receipt refusal',
		reds: [PLAIN_SUBSTRING],
		routed: [false],
	},
	{
		title: 'R-7: the cut case only holds rollback-flagged reds → the bare no red receipt refusal',
		reds: [CUT],
		rollback: true,
		routed: [false],
	},
]

describe(
	'tdd green of a case whose red sits under a cut title',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		// whole titles, written out: a `$title` template is cut by vitest (CID-1)
		for (const row of ROWS)
			it(row.title, async () => {
				const output = await greenAfter(row)

				const block = blockOf(output)
				const routeLines = row.reds.map((cut) => routeLineOf({ block, cut }))
				const found = routeLines.filter((line) => line !== -1)
				expect({
					bare: output.split('\n').includes(`refused  ${labelOf(WHOLE)}  ${NO_RED_RECEIPT}`),
					routed: routeLines.map((line) => line !== -1),
					distinctLines: new Set(found).size === found.length,
					planId: /STP-1|R-5|D3|Q-2/.test(output),
				}).toEqual({
					bare: !row.routed.some(Boolean),
					routed: row.routed,
					distinctLines: true,
					planId: false,
				})
			})
	},
)
