/**
 * The names of the test file one case reaches on the base: the table of a sibling suite, what feeds a write, and the
 * scope a name is declared in. Real base runs.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	REACH_BASE_FILES,
	REACH_LOT_FILES,
	REACH_TEST_FILE,
} from '../../../test/base-red-case-reach.constants.ts'
import { BASE_FILES } from '../../../test/base-red-lot-symbol.constants.ts'
import {
	FED_WRITE_ROWS,
	SCOPE_ROWS,
	SIBLING_SUITE_ROWS,
} from '../../../test/case-reach-scope.constants.ts'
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
function comparedOf(verdict: BaseRedVerdict | undefined): ReachOutcome | undefined {
	if (verdict === undefined) return undefined
	if (verdict.kind !== 'refused') return { kind: verdict.kind }
	const { kind, reason, cannotJudge, evidence } = verdict
	return { kind, reason, cannotJudge, evidence }
}

/** Runs the row's cases on the base of a package holding it: what each did there, by its name. */
async function reachedOutcomesOf(row: ReachRow): Promise<Record<string, ReachOutcome | undefined>> {
	const root = createVitestPackage({ files: { ...BASE_FILES, ...REACH_BASE_FILES } })
	for (const [file, text] of Object.entries({ ...REACH_LOT_FILES, [REACH_TEST_FILE]: row.test })) {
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
	const verdicts = await runCasesOnBase({
		root,
		base: 'HEAD',
		presence: presenceOf({ root, base: 'HEAD' }),
		declaration: declarationOfManifest(readPackageJson(root)),
		testCases,
	})
	return Object.fromEntries(
		testCases.map((testCase) => [testCase.name, comparedOf(verdicts.get(caseLabel(testCase)))]),
	)
}

describe('runCasesOnBase: the names a case reaches', { timeout: BASE_RED_SCENARIO_TIMEOUT }, () => {
	it.each(Object.entries({ ...SIBLING_SUITE_ROWS, ...FED_WRITE_ROWS, ...SCOPE_ROWS }))(
		'%s',
		async (_name, row) => {
			const outcomes = await reachedOutcomesOf(row)

			expect(outcomes).toEqual(row.cases)
		},
	)
})
