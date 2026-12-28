/**
 * The base run of the cases of a file that reads what the lot adds: each case is judged on what it reaches itself, its
 * neighbours' reads aside. Real base runs.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	DEPENDED_ROWS,
	LATE_READ_ROWS,
	LOAD_ROWS,
	NEIGHBOUR_ROWS,
	NON_RED_ROWS,
	NOT_REACHED_ROWS,
	REACH_BASE_FILES,
	REACH_LOT_FILES,
	REACH_TEST_FILE,
	SIBLING_TABLE_ROWS,
	TABLE_ROWS,
	UNCHANGED_ROWS,
	UNTOLD_ROWS,
} from '../../../test/base-red-case-reach.constants.ts'
import { BASE_FILES } from '../../../test/base-red-lot-symbol.constants.ts'
import { presenceOf } from '../../../test/presence.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { BASE_RED_SCENARIO_TIMEOUT } from '../../../test/tdd-runners-base-red-workspace.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { runCasesOnBase } from './base-red.ts'
import { caseLabel } from './case-id.ts'
import { declarationOfManifest } from './package-declaration.ts'

import { describe, expect, it } from 'vitest'

import type { ReachOutcome, ReachRow } from '../../../test/base-red-case-reach.types.ts'
import type { BaseRedVerdict } from './base-red.types.ts'
import type { RunCase } from './tdd.types.ts'

/** What a row compares of one verdict. */
function outcomeOf(verdict: BaseRedVerdict | undefined): ReachOutcome | undefined {
	if (verdict === undefined) return undefined
	if (verdict.kind !== 'refused') return { kind: verdict.kind }
	const { kind, reason, cannotJudge, evidence } = verdict
	return { kind, reason, cannotJudge, evidence }
}

/** Runs the row's cases on the base of a package holding it: what each did there, by its name. */
async function outcomesOf(row: ReachRow): Promise<Record<string, ReachOutcome | undefined>> {
	const root = createVitestPackage({ files: { ...BASE_FILES, ...REACH_BASE_FILES } })
	const written = { ...REACH_LOT_FILES, ...row.written, [REACH_TEST_FILE]: row.test }
	for (const [file, text] of Object.entries(written)) {
		mkdirSync(dirname(join(root, file)), { recursive: true })
		writeFileSync(join(root, file), text)
	}
	const testCases: RunCase[] = Object.keys(row.cases).map((name) => ({
		file: REACH_TEST_FILE,
		name,
		project: '',
		body: '',
		state: 'passed',
		caseHash: '',
		ofChange: true,
		ofBase: false,
	}))
	const { dependencies } = row
	const verdicts = await runCasesOnBase({
		root,
		base: 'HEAD',
		presence: presenceOf({ root, base: 'HEAD' }),
		declaration: declarationOfManifest(readPackageJson(root)),
		testCases,
		...(dependencies && { dependenciesOf: () => dependencies }),
	})
	return Object.fromEntries(
		testCases.map((testCase) => [testCase.name, outcomeOf(verdicts.get(caseLabel(testCase)))]),
	)
}

/** One case per row of the table: the outcomes of its cases on the base. */
function judgesEachCase(rows: Record<string, ReachRow>): void {
	it.each(Object.entries(rows))('%s', async (_name, row) => {
		const outcomes = await outcomesOf(row)

		expect(outcomes).toEqual(row.cases)
	})
}

const TIMED = { timeout: BASE_RED_SCENARIO_TIMEOUT }

describe('runCasesOnBase: two cases of one file', TIMED, () => {
	judgesEachCase(NEIGHBOUR_ROWS)
})

describe('runCasesOnBase: the rows of one literal table', TIMED, () => {
	judgesEachCase(TABLE_ROWS)
})

describe('runCasesOnBase: a name a case reaches through what it depends on', TIMED, () => {
	judgesEachCase(DEPENDED_ROWS)
})

describe('runCasesOnBase: a name reached through code the file runs at load', TIMED, () => {
	judgesEachCase(LOAD_ROWS)
})

describe('runCasesOnBase: a case whose reads cannot be told apart from its file', TIMED, () => {
	judgesEachCase(UNTOLD_ROWS)
})

describe('runCasesOnBase: a name a case does not reach', TIMED, () => {
	judgesEachCase(NOT_REACHED_ROWS)
})

describe('runCasesOnBase: a red that stays counted', TIMED, () => {
	judgesEachCase(UNCHANGED_ROWS)
})

describe('runCasesOnBase: a failure that is no red, read per case', TIMED, () => {
	judgesEachCase(NON_RED_ROWS)
})

describe('runCasesOnBase: a new name the case reads through code written late', TIMED, () => {
	judgesEachCase(LATE_READ_ROWS)
})

describe('runCasesOnBase: the computed table of a sibling test', TIMED, () => {
	judgesEachCase(SIBLING_TABLE_ROWS)
})
