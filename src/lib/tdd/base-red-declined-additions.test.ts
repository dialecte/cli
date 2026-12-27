/**
 * The base run of a case that fails at the base on what a lot adds to an existing file: the base cannot judge it.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	ADDED_KEY_CALL_TEST_TEXT,
	DECLINED_ADDITION_ROWS,
	OPERATIONS_BASE_TEXT,
	OPERATIONS_FILE,
	OPERATIONS_LOT_TEXT,
} from '../../../test/base-red-declined-additions.constants.ts'
import {
	ADD_TEST_FILE,
	BASE_FILES,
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
	committed: Record<string, string>
	written: Record<string, string>
	dependencies?: readonly string[]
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
		...(params.dependencies && { dependenciesOf: () => params.dependencies ?? [] }),
	})
}

describe(
	'runCaseOnBase: a failure at the base on a key the lot adds',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		it('a case throwing on a new key of an object of a behaviour module → cannot judge, with the key', async () => {
			const verdict = await runOnBase({
				committed: { [OPERATIONS_FILE]: OPERATIONS_BASE_TEXT },
				written: {
					[OPERATIONS_FILE]: OPERATIONS_LOT_TEXT,
					[ADD_TEST_FILE]: ADDED_KEY_CALL_TEST_TEXT,
				},
			})

			expect(verdict).toMatchObject({
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{
						file: ADD_TEST_FILE,
						target: OPERATIONS_FILE,
						names: [],
						keys: ['OPERATIONS.multiply'],
						entirelyNew: false,
					},
				],
			})
		})
	},
)

describe(
	'runCaseOnBase: a failure at the base on what a lot adds to a declined file',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		it.each(Object.entries(DECLINED_ADDITION_ROWS))('%s', async (_name, row) => {
			const verdict = await runOnBase(row)

			expect({ judged: !('cannotJudge' in verdict), verdict }).toMatchObject({
				judged: row.judged ?? false,
				verdict: row.expected,
			})
		})
	},
)
