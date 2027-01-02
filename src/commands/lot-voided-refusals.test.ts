/**
 * `lot voided` refuses, exit 2 (exit 1 when the cases cannot be listed), and writes nothing: no signature, a signer
 * that is no person, the wrong place, no red receipt, a red already void, a case no longer listed. `lot gone` on a
 * listed case names `lot voided`.
 */
import { realpathSync } from 'node:fs'
import { basename } from 'node:path'

import { rebuiltLot } from '../../test/carry-tdd-workspace.ts'
import { UNREADABLE_DECLARATION_TEXT } from '../../test/carry-workspace.constants.ts'
import {
	A4_AGAIN_CALL,
	A4_CALL,
	A4_LABEL,
	A4_RED_AT,
	FIRST_PROJECT,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_PRODUCTION,
	RETIRE_REASON,
	SECOND_PROJECT,
	SUM_CALL,
	SUM_LABEL,
} from '../../test/retire-lot.constants.ts'
import { retireTestOf, retireWordsOf, runByProjects, stateOf } from '../../test/retire-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { retireAs, voidA4, voidedLotOf } from '../../test/voided-lot.ts'
import { linesOf } from '../lib/print/print.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { PERSON_PLACEHOLDER } from '../lib/store/signer-rules.constants.ts'
import { readCaseHashes } from '../lib/tdd/tdd-state.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The main checkout as git and the cli print it: canonical. */
function mainOf(stranded: StrandedLot): string {
	return realpathSync.native(stranded.lot.start.repository)
}

function signerLineOf(by: string) {
	return function lineOf(stranded: StrandedLot): string {
		return `lot voided --by ${by}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout ${mainOf(stranded)}`
	}
}

function noRedOf(params: { label: string; lot: string }): string {
	return `lot voided: ${params.label} holds no red receipt in lot ${params.lot}: nothing to void; a red carried from another lot is recorded by the first tdd red here: void it after that run`
}

function notListedLine(): string {
	return `lot voided: ${A4_LABEL} is no longer a case of its test file, or its file left the change: a person retires its red with lot gone`
}

function signatureLineOf(params: { stranded: StrandedLot; lot: string }): string {
	const words = `lot voided ${shellWord(A4_LABEL)} ${shellWord(RETIRE_REASON)}`
	return `${words}: voiding a red is a person's signature; a person runs, from the main checkout ${shellWord(mainOf(params.stranded))}: ${words} --by ${PERSON_PLACEHOLDER} --lot ${params.lot}`
}

type Refusal = {
	row: string
	retireVerb?: 'gone'
	/** The case's form in the lot base too. */
	committedCall?: string
	given?: (stranded: StrandedLot) => void | Promise<void>
	cwd?: (stranded: StrandedLot) => string
	words?: (stranded: StrandedLot) => string[]
	exitCode?: number
	line: (stranded: StrandedLot) => string | Promise<string>
}

const ROWS: Refusal[] = [
	{
		row: 'no --by, from the lot worktree -> the line a person runs, with the lot',
		cwd: (stranded) => stranded.lot.worktree,
		words: (stranded) => retireWordsOf({ stranded, by: false, lot: false }),
		line: (stranded) => signatureLineOf({ stranded, lot: shellWord(stranded.name) }),
	},
	{
		row: 'no --by, from the main checkout -> the line a person runs, with <lot>',
		words: (stranded) => retireWordsOf({ stranded, by: false, lot: false }),
		line: (stranded) => signatureLineOf({ stranded, lot: '<lot>' }),
	},
	...['orchestrator', 'lot-session', 'implementer'].map((by): Refusal => ({
		row: `--by ${by} -> a person signs here, the verb named`,
		words: (stranded) => retireWordsOf({ stranded, by }),
		line: signerLineOf(by),
	})),
	{
		row: "a person's line run from the lot worktree -> the place refusal",
		cwd: (stranded) => stranded.lot.worktree,
		line: (stranded) =>
			`lot voided --by is a person's signature: run it from the main checkout ${mainOf(stranded)} of the lot's repository`,
	},
	{
		row: '--by <your name> -> a placeholder is no name',
		words: (stranded) => retireWordsOf({ stranded, by: '<your name>' }),
		line: () =>
			'voided: refused: --by <your name> is a placeholder, not a name: sign with your own name',
	},
	{
		row: 'a case with no red receipt -> nothing to void',
		words: (stranded) => retireWordsOf({ stranded, testCase: SUM_LABEL }),
		line: (stranded) => noRedOf({ label: SUM_LABEL, lot: stranded.name }),
	},
	{
		row: 'a label two projects run, named without one -> the projects',
		given: (stranded) => runByProjects({ stranded, projects: [FIRST_PROJECT, SECOND_PROJECT] }),
		line: (stranded) =>
			`lot voided: ${A4_LABEL} holds no red receipt in lot ${stranded.name}: nothing to void; the label is run by the projects ${FIRST_PROJECT}, ${SECOND_PROJECT}: name the case with its [project]`,
	},
	{
		row: 'a red already void -> said so',
		given: async (stranded) => {
			await voidA4({ stranded })
		},
		line: () =>
			`lot voided: the red of ${A4_LABEL} (at ${A4_RED_AT.toISOString()}) is already void`,
	},
	{
		row: 'a case that left its file -> lot gone is named',
		given: (stranded) =>
			writeFiles({
				root: stranded.lot.worktree,
				files: { [RETIRE_FILE]: retireTestOf([SUM_CALL]) },
			}),
		line: notListedLine,
	},
	{
		row: 'a case whose file is back at the base bytes -> lot gone is named',
		committedCall: A4_AGAIN_CALL,
		given: (stranded) =>
			writeFiles({
				root: stranded.lot.worktree,
				files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_AGAIN_CALL]) },
			}),
		line: notListedLine,
	},
	{
		row: 'the cases cannot be listed -> exit 1, the failure under the verb',
		given: (stranded) =>
			writeFiles({
				root: stranded.lot.worktree,
				files: { [LOT_FILE]: UNREADABLE_DECLARATION_TEXT },
			}),
		exitCode: 1,
		line: async (stranded) => {
			const listed = await readCaseHashes({ root: stranded.lot.worktree })
			return `lot voided: ${'failure' in listed ? listed.failure : 'the listing did not fail'}`
		},
	},
	{
		row: 'lot gone on a case still listed -> lot voided is named',
		retireVerb: 'gone',
		line: () =>
			`lot gone: ${A4_LABEL} is still in its test file: put it right (restore its test form, or lot revised and tdd red); a red is retired only when its case left the file or the change; when its red no longer stands for the case, a person voids it with lot voided`,
	},
]

describe('lot voided refuses and writes nothing', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each(ROWS)('$row', async (row) => {
		const stranded = await voidedLotOf({ committedCall: row.committedCall })
		await row.given?.(stranded)
		const before = stateOf({ stranded })
		const line = await row.line(stranded)
		const cwd = (row.cwd ?? ((lot: StrandedLot) => lot.lot.start.repository))(stranded)
		const words = (row.words ?? ((lot: StrandedLot) => retireWordsOf({ stranded: lot })))(stranded)

		const result = await retireAs({ retireVerb: row.retireVerb ?? 'voided', cwd, words })

		expect({
			exitCode: result.exitCode,
			printed: linesOf(result.output).filter((shown) => shown === line),
			state: stateOf({ stranded }),
		}).toEqual({ exitCode: row.exitCode ?? 2, printed: [line], state: before })
	})

	it('a case a rebuilt lot has not yet run tdd red on -> nothing to void, the carry named', async () => {
		const lot = await rebuiltLot({
			committed: {
				[RETIRE_PRODUCTION]: RETIRE_BUGGY,
				[RETIRE_FILE]: retireTestOf([SUM_CALL]),
			},
			source: { canned: true },
			rebuilt: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]) },
		})
		const stranded = { lot, name: basename(lot.lotFolder) }

		const before = stateOf({ stranded })

		const result = await voidA4({ stranded })

		expect({
			exitCode: result.exitCode,
			first: linesOf(result.output)[0],
			state: stateOf({ stranded }),
		}).toEqual({
			exitCode: 2,
			first: noRedOf({ label: A4_LABEL, lot: stranded.name }),
			state: before,
		})
	})
})
