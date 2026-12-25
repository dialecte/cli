/**
 * The base run of a case whose load fails at the base on a new export of a modified module while it also reads a
 * declined constants file: the declined route keeps the evidence out, so the case is refused without cannot-judge (row D1).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { DECLINED_READ_AND_MODULE_SCOPE_CALL_TEST_TEXT } from '../../../test/base-red-load-declined.constants.ts'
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
		packageJson: readPackageJson(root),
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
	'runCaseOnBase: a load failure with a declined read',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		it('D1 a module-scope call of a new export of a modified module plus a read of a declined constants file → refused on the declined route, no cannot-judge', async () => {
			const verdict = await runOnBase({
				committed: { [LIMITS_FILE]: LIMITS_BASE_TEXT },
				written: {
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[LIMITS_FILE]: LIMITS_LOT_TEXT,
					[ADD_TEST_FILE]: DECLINED_READ_AND_MODULE_SCOPE_CALL_TEST_TEXT,
				},
			})

			expect(verdict).toMatchObject({ kind: 'refused' })
			expect(verdict).not.toHaveProperty('cannotJudge')
		})
	},
)
