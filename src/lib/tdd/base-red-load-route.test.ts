/**
 * The base run of a case that fails to load at the base: a module the lot adds explains the failure whatever the
 * declined route of the case (row L1).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { ADDED_MODULE_AND_DECLINED_NAME_TEST_TEXT } from '../../../test/base-red-load-route.constants.ts'
import {
	ADD_TEST_FILE,
	BASE_FILES,
	LIMITS_BASE_TEXT,
	LIMITS_FILE,
	LIMITS_LOT_TEXT,
	MULTIPLY_FILE,
	MULTIPLY_TEXT,
	ONE_CASE_NAME,
} from '../../../test/base-red-lot-symbol.constants.ts'
import { presenceOf } from '../../../test/presence.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { BASE_RED_SCENARIO_TIMEOUT } from '../../../test/tdd-runners-base-red-workspace.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { runCaseOnBase } from './base-red.ts'
import { declarationOfManifest } from './package-declaration.ts'

import { describe, expect, it } from 'vitest'

import type { BaseRedVerdict } from './base-red.types.ts'

/** Commits `committed` over the base package, writes `written` in the lot's tree, and runs the test file's case on the base. */
async function runOnBase(params: {
	committed?: Record<string, string>
	written: Record<string, string>
}): Promise<BaseRedVerdict> {
	const root = createVitestPackage({ files: { ...BASE_FILES, ...params.committed } })
	for (const [file, text] of Object.entries(params.written)) {
		mkdirSync(dirname(join(root, file)), { recursive: true })
		writeFileSync(join(root, file), text)
	}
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
	})
}

describe(
	'runCaseOnBase: a load failure at the base',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		it('L1 a test file importing a module the lot adds and also reading a new name of a declined constants file fails to load at the base → cannot judge, with the evidence (the declined route does not cancel it)', async () => {
			const verdict = await runOnBase({
				committed: { [LIMITS_FILE]: LIMITS_BASE_TEXT },
				written: {
					[LIMITS_FILE]: LIMITS_LOT_TEXT,
					[MULTIPLY_FILE]: MULTIPLY_TEXT,
					[ADD_TEST_FILE]: ADDED_MODULE_AND_DECLINED_NAME_TEST_TEXT,
				},
			})

			expect(verdict).toMatchObject({ kind: 'refused', cannotJudge: true })
			expect(verdict).toHaveProperty('evidence')
		})
	},
)
