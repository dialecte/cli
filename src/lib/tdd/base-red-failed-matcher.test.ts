/**
 * A matcher miss in the base run (rows B-1, B-2): the mark is not believed there, so the case is refused as an error,
 * and cannot be judged when the evidence reader finds a name the lot adds.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	ADD_FILE,
	ADD_KEPT_AND_MULTIPLY_TEXT,
	ADD_TEST_FILE,
	BASE_FILES,
	ONE_CASE_NAME,
} from '../../../test/base-red-lot-symbol.constants.ts'
import {
	MATCHER_HELPER_FILE,
	MATCHER_HELPER_TEST_TEXT,
	MATCHER_HELPER_TEXT,
	ONE_OF_OLD_NAME_TEST_TEXT,
} from '../../../test/failed-matcher.constants.ts'
import { presenceOf } from '../../../test/presence.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { BASE_RED_SCENARIO_TIMEOUT } from '../../../test/tdd-runners-base-red-workspace.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { runCaseOnBase } from './base-red.ts'
import { declarationOfManifest } from './package-declaration.ts'

import { describe, expect, it } from 'vitest'

import type { BaseRedVerdict } from './base-red.types.ts'

/**
 * Writes `written` over the committed base package and runs the test file's case on the base with the test file's
 * dependencies the caller names.
 */
async function runOnBase(params: {
	written: Record<string, string>
	dependencies?: readonly string[]
}): Promise<BaseRedVerdict> {
	const root = createVitestPackage({ files: BASE_FILES })
	for (const [file, text] of Object.entries(params.written)) {
		mkdirSync(dirname(join(root, file)), { recursive: true })
		writeFileSync(join(root, file), text)
	}
	const dependencies = params.dependencies
	return runCaseOnBase({
		root,
		base: 'HEAD',
		presence: presenceOf({ root, base: 'HEAD' }),
		declaration: declarationOfManifest(readPackageJson(root)),
		testCase: {
			file: ADD_TEST_FILE,
			name: ONE_CASE_NAME,
			project: '',
			body: '',
			state: 'passed',
			caseHash: '',
			ofChange: true,
			ofBase: false,
		},
		...(dependencies && { dependenciesOf: () => dependencies }),
	})
}

type Row = {
	written: Record<string, string>
	dependencies?: readonly string[]
	/** The first words of the refusal. */
	reason: RegExp
	/** The evidence the verdict carries, with `cannotJudge`; undefined: neither. */
	evidence?: object[]
}

const CASES: Record<string, Row> = {
	"a helper's matcher answers no on a name the lot adds → refused, cannot judge, the evidence": {
		written: {
			[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
			[MATCHER_HELPER_FILE]: MATCHER_HELPER_TEXT,
			[ADD_TEST_FILE]: MATCHER_HELPER_TEST_TEXT,
		},
		dependencies: [MATCHER_HELPER_FILE],
		reason: /^error \(not a red\): not the product/,
		evidence: [
			{ file: MATCHER_HELPER_FILE, target: ADD_FILE, names: ['multiply'], entirelyNew: false },
		],
	},
	'a toBeOneOf miss, no name of the lot read → refused as an error, no evidence': {
		written: {
			[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
			[ADD_TEST_FILE]: ONE_OF_OLD_NAME_TEST_TEXT,
		},
		reason: /^error \(not a red\): expect\(received\)\.toBeOneOf\(\)/,
	},
}

describe(
	'runCaseOnBase: a failed matcher at the base',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		for (const [name, row] of Object.entries(CASES))
			it(name, async () => {
				const verdict = await runOnBase(row)

				expect(verdict).toMatchObject({
					kind: 'refused',
					reason: expect.stringMatching(row.reason),
					...(row.evidence && { cannotJudge: true, evidence: row.evidence }),
				})
				expect('cannotJudge' in verdict).toBe(row.evidence !== undefined)
				expect('evidence' in verdict).toBe(row.evidence !== undefined)
			})
	},
)
