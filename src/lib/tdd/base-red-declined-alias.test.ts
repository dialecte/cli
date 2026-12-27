/**
 * The base run of a case that fails to load at the base on a new export of a modified module and reads a name of a
 * declined constants file through a path alias: the evidence resolves the alias, so the base cannot judge the case,
 * naming both targets (row DR3).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	ALIAS_VITEST_CONFIG_TEXT,
	ALIASED_DECLINED_READ_AND_MODULE_SCOPE_CALL_TEST_TEXT,
	VITEST_CONFIG_FILE,
} from '../../../test/base-red-declined-alias.constants.ts'
import {
	ADD_FILE,
	ADD_KEPT_AND_MULTIPLY_TEXT,
	ADD_TEST_FILE,
	BASE_FILES,
	LIMITS_BASE_TEXT,
	LIMITS_FILE,
	LIMITS_LOT_TEXT,
	ONE_CASE_NAME,
} from '../../../test/base-red-lot-symbol.constants.ts'
import { presenceOf } from '../../../test/presence.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { BASE_RED_SCENARIO_TIMEOUT } from '../../../test/tdd-runners-base-red-workspace.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { runCaseOnBase } from './base-red.ts'
import { declarationOfManifest } from './package-declaration.ts'

import { describe, expect, it } from 'vitest'

describe(
	'runCaseOnBase: a declined read through a path alias',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		it('DR3 a module-scope call of a new export plus a read of a declined constants file by an alias → cannot judge, the evidence of both targets', async () => {
			const root = createVitestPackage({
				files: {
					...BASE_FILES,
					[VITEST_CONFIG_FILE]: ALIAS_VITEST_CONFIG_TEXT,
					[LIMITS_FILE]: LIMITS_BASE_TEXT,
				},
			})
			const written = {
				[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
				[LIMITS_FILE]: LIMITS_LOT_TEXT,
				[ADD_TEST_FILE]: ALIASED_DECLINED_READ_AND_MODULE_SCOPE_CALL_TEST_TEXT,
			}
			for (const [file, text] of Object.entries(written)) {
				mkdirSync(dirname(join(root, file)), { recursive: true })
				writeFileSync(join(root, file), text)
			}

			const verdict = await runCaseOnBase({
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

			expect(verdict).toMatchObject({
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{ file: ADD_TEST_FILE, target: ADD_FILE, names: ['multiply'], entirelyNew: false },
					{ file: ADD_TEST_FILE, target: LIMITS_FILE, names: ['nextLimit'], entirelyNew: false },
				],
			})
		})
	},
)
