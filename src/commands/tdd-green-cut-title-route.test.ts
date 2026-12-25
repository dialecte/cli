/**
 * The route `tdd green` prints for a case whose red sits under a cut title (STP-1 R-5), applied end to end on a real lot:
 * `lot moved <cut> <whole> "<reason>"`, `tdd red` (carries the cut red flagged `moved`), `tdd green` (passes); a carry
 * refused for the test code the case depends on or for its own code is a named refusal; a cut case whose reds a person
 * retired gets the bare refusal (R-7).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { retirementLineOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { RETIREMENTS_FILE } from '../lib/store/retirements.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import {
	MOVED_DEPENDENCY_DIFFERS,
	MOVED_OWN_CODE_DIFFERS,
	NO_RED_RECEIPT,
} from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const FILE = 'src/ws.test.ts'
const HELPER = 'test/expected.ts'
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const WHOLE = "'WS-5 alive, no start recorded -> unconfirmed'"
const CUT = "'WS-5 alive, no start recorded -> unco…'"
const WHOLE_LABEL = `${FILE}::writerStateOf > ${WHOLE}`
const CUT_LABEL = `${FILE}::writerStateOf > ${CUT}`
const REASON = 'vitest cut the title of the row'

/** One case whose title the environment names: the call text never changes, only the name the run reports. */
const TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('writerStateOf', () => {",
	"\tit(process.env.CUT_CASE_TITLE ?? 'unset', () => { expect(add(1, 2)).toBe(3) })",
	'})',
	'',
].join('\n')

/** The same case reading its expected sum from a shared test helper. */
const READING_TEXT = TEST_TEXT.replace(
	"import { add } from './add.ts'",
	`import { add } from './add.ts'\nimport { EXPECTED } from '../${HELPER}'`,
).replace('.toBe(3)', '.toBe(EXPECTED)')

/** The lines of a verb's output. */
function linesOf(output: string): string[] {
	return output.split('\n')
}

/** Splits shell words as a shell reads them: single quotes, double quotes, and a backslash outside quotes. */
function shellWordsOf(text: string): string[] {
	const words: string[] = []
	let word: string | undefined
	let quote: string | undefined
	let escaped = false
	for (const character of text) {
		if (escaped) {
			word = (word ?? '') + character
			escaped = false
		} else if (quote !== undefined) {
			if (character === quote) quote = undefined
			else word = (word ?? '') + character
		} else if (character === "'" || character === '"') {
			quote = character
			word = word ?? ''
		} else if (character === '\\') {
			escaped = true
			word = word ?? ''
		} else if (/\s/.test(character)) {
			if (word !== undefined) words.push(word)
			word = undefined
		} else word = (word ?? '') + character
	}
	if (word !== undefined) words.push(word)
	return words
}

/** The three words after `lot moved` the green's refusal prints (the pair and the reason placeholder), or none. */
function printedRouteOf(output: string): string[] {
	const line = linesOf(output).find((candidate) => candidate.includes(`lot moved '`))
	if (line === undefined) return []
	const words = shellWordsOf(line.slice(line.indexOf('lot moved') + 'lot moved'.length))
	return words.slice(0, 3)
}

/** A lot whose worktree holds the stub production and `text`, the case red under the cut title, production then done. */
async function lotRedUnderCut(params: { text: string; helper?: string }): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: { 'src/add.ts': STUB },
		source: { canned: true },
		rebuilt: {
			[FILE]: params.text,
			...(params.helper !== undefined && { [HELPER]: params.helper }),
		},
		from: false,
	})
	vi.stubEnv('CUT_CASE_TITLE', CUT)
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	writeFiles({ root: lot.worktree, files: { 'src/add.ts': DONE } })
	vi.stubEnv('CUT_CASE_TITLE', WHOLE)
	return lot
}

/** The pair and reason placeholder a `tdd green` of the lot prints in its route (none when it prints no route). */
async function printedRouteOfGreen(lot: RebuiltLot): Promise<string[]> {
	const green = await tddIn({ cwd: lot.worktree, argv: ['green'] })
	return printedRouteOf(green.output)
}

/** Runs the printed route's `lot moved` words (the reason placeholder filled), then `tdd red`; the red's lines. */
async function appliedMoveAndRed(params: {
	lot: RebuiltLot
	route: string[]
}): Promise<{ moved: number; red: string[]; redExit: number }> {
	const { lot } = params
	const [from, to] = params.route
	const moved = await lotCommand({
		cwd: lot.worktree,
		argv: ['moved', from ?? '', to ?? '', REASON],
	})
	const red = await tddIn({ cwd: lot.worktree, argv: ['red'] })
	return { moved: moved.exitCode, red: linesOf(red.output), redExit: red.exitCode }
}

describe('the shell word reader of this file', () => {
	for (const [name, label] of [
		['the cut id', CUT_LABEL],
		['the whole id', WHOLE_LABEL],
	])
		it(`reads ${name} back from its shell word, then the quoted placeholder`, () => {
			expect(shellWordsOf(`${shellWord(label)} ${shellWord(label)} "<reason>"`)).toEqual([
				label,
				label,
				'<reason>',
			])
		})
})

describe(
	'the route of a cut-title orphan, applied on a lot',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('R-5: the printed lot moved pair, then tdd red, then tdd green → the red carried flagged moved, the green passes', async () => {
			const lot = await lotRedUnderCut({ text: TEST_TEXT })

			const printed = await printedRouteOfGreen(lot)
			const route = await appliedMoveAndRed({ lot, route: printed })
			const green = await tddIn({ cwd: lot.worktree, argv: ['green'] })
			const ledger = readLedger(lot.worktree)
			const carried =
				'failure' in ledger
					? []
					: ledger.entries.filter(
							(entry) =>
								entry.kind === 'red' &&
								`${entry.file}::${entry.name}` === WHOLE_LABEL &&
								entry.flags?.includes('moved'),
						)

			expect({
				moved: route.moved,
				redLine: route.red.some((line) =>
					line.startsWith(`red      ${WHOLE_LABEL}  moved from ${CUT_LABEL}`),
				),
				carried: carried.length,
				greenExit: green.exitCode,
				greenLine: linesOf(green.output).some(
					(line) => line.startsWith('green ') && line.includes(WHOLE_LABEL),
				),
			}).toEqual({ moved: 0, redLine: true, carried: 1, greenExit: 0, greenLine: true })
		})

		it('R-5: the pair moved, the shared test helper it reads edited since the red → tdd red refused naming the helper', async () => {
			const lot = await lotRedUnderCut({
				text: READING_TEXT,
				helper: 'export const EXPECTED = 3\n',
			})
			// the route is printed by a green run before the helper is edited: a run over an edited helper is refused whole
			const printed = await printedRouteOfGreen(lot)
			writeFiles({ root: lot.worktree, files: { [HELPER]: 'export const EXPECTED = 1 + 2\n' } })

			const route = await appliedMoveAndRed({ lot, route: printed })

			expect({
				moved: route.moved,
				refused: route.red.some(
					(line) =>
						line ===
						`refused  ${WHOLE_LABEL}  ${fillMessage({ template: MOVED_DEPENDENCY_DIFFERS, values: { from: CUT_LABEL, files: HELPER } })}`,
				),
			}).toEqual({ moved: 0, refused: true })
		})

		it('R-5: the pair moved, its file holding a statement the red-time file did not → tdd red refused naming that code', async () => {
			const lot = await lotRedUnderCut({ text: TEST_TEXT })
			const path = join(lot.worktree, FILE)
			writeFileSync(
				path,
				readFileSync(path, 'utf8').replace(
					"import { describe, expect, it } from 'vitest'",
					"import { describe, expect, it } from 'vitest'\nconst SPARE = 1",
				),
			)

			const printed = await printedRouteOfGreen(lot)
			const route = await appliedMoveAndRed({ lot, route: printed })

			expect({
				moved: route.moved,
				refused: route.red.some(
					(line) =>
						line ===
						`refused  ${WHOLE_LABEL}  ${fillMessage({ template: MOVED_OWN_CODE_DIFFERS, values: { from: CUT_LABEL, statement: 'const SPARE = 1' } })}`,
				),
			}).toEqual({ moved: 0, refused: true })
		})

		it('R-7: the red under the cut title retired by a person → the bare no red receipt refusal', async () => {
			const lot = await lotRedUnderCut({ text: TEST_TEXT })
			appendFileSync(
				join(lot.lotFolder, RETIREMENTS_FILE),
				`${JSON.stringify(retirementLineOf({ label: CUT_LABEL, redAt: TDD_NOW, through: TDD_NOW }))}\n`,
			)

			const green = await tddIn({ cwd: lot.worktree, argv: ['green'] })

			expect(linesOf(green.output)).toContain(`refused  ${WHOLE_LABEL}  ${NO_RED_RECEIPT}`)
		})
	},
)
