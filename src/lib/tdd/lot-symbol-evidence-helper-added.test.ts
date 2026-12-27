/** A helper the lot adds imports a production module the lot adds, by a nested path; the test file imports the helper. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { evidenceOfCase } from '../../../test/lot-symbol-evidence-fixtures.ts'
import {
	ADDED_MODULE_FILE,
	ADDED_MODULE_TEXT,
	ADD_TEST_FILE,
	BASE_FILES,
	HELPER_FILE,
	HELPER_OF_ADDED_MODULE_TEXT,
	ONE_CASE_NAME,
	RUNNABLE_TEST_OF_HELPER_TEXT,
	TEST_OF_HELPER_TEXT,
	TYPED_BASE_TEXT,
	TYPED_FILE,
	TYPED_LOT_TEXT,
} from '../../../test/lot-symbol-evidence-helper-added.constants.ts'
import { presenceOf } from '../../../test/presence.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { BASE_RED_SCENARIO_TIMEOUT } from '../../../test/tdd-runners-base-red-workspace.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { runCaseOnBase } from './base-red.ts'
import { declarationOfManifest } from './package-declaration.ts'

import { describe, expect, it } from 'vitest'

describe('a lot-added helper reaching a lot-added production module', () => {
	it('H1: the helper reads the added module, a type-only name of a third target read falsely → the helper and the added module only', () => {
		expect(
			evidenceOfCase({
				files: { [ADD_TEST_FILE]: TEST_OF_HELPER_TEXT, [HELPER_FILE]: HELPER_OF_ADDED_MODULE_TEXT },
				targets: [ADDED_MODULE_FILE, TYPED_FILE],
				base: { [TYPED_FILE]: TYPED_BASE_TEXT },
				lot: { [ADDED_MODULE_FILE]: ADDED_MODULE_TEXT, [TYPED_FILE]: TYPED_LOT_TEXT },
				expected: undefined,
			}),
		).toEqual([
			{ file: HELPER_FILE, target: ADDED_MODULE_FILE, names: ['runStation'], entirelyNew: true },
		])
	})

	it(
		'H2: the test file fails to load at the base on the added module its lot-added helper imports, a type-only name of a third file read falsely → refused, cannot judge, the added module only',
		{ timeout: BASE_RED_SCENARIO_TIMEOUT },
		async () => {
			const root = createVitestPackage({ files: { ...BASE_FILES, [TYPED_FILE]: TYPED_BASE_TEXT } })
			const written = {
				[ADDED_MODULE_FILE]: ADDED_MODULE_TEXT,
				[TYPED_FILE]: TYPED_LOT_TEXT,
				[HELPER_FILE]: HELPER_OF_ADDED_MODULE_TEXT,
				[ADD_TEST_FILE]: RUNNABLE_TEST_OF_HELPER_TEXT,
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
				dependenciesOf: () => [HELPER_FILE],
			})

			expect(verdict).toMatchObject({
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{
						file: HELPER_FILE,
						target: ADDED_MODULE_FILE,
						names: ['runStation'],
						entirelyNew: true,
					},
				],
			})
		},
	)
})
