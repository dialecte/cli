/**
 * The base run of a case that fails at the base on a name the lot adds (rows U1-U7): refused and
 * `cannotJudge` with the evidence when the failure is of a kind a missing name explains; refused as today otherwise;
 * a red kind never converted. A case the base ran and failed says so, never beside `cannotJudge` (row U9).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	ADDED_MODULE_TEST_TEXT,
	ADD_KEPT_AND_MULTIPLY_TEXT,
	ADD_FILE,
	ADD_TEST_FILE,
	BASE_FILES,
	BROKEN_LOAD_TEST_TEXT,
	CONFIG_BASE_TEXT,
	CONFIG_FILE,
	CONFIG_LOT_TEXT,
	DECLINED_AND_NEW_EXPORT_TEST_TEXT,
	HELPER_FILE,
	HELPER_GUARD_TEXT,
	HELPER_TEST_TEXT,
	HELPER_TEXT,
	LIMITS_BASE_TEXT,
	LIMITS_FILE,
	LIMITS_LOT_TEXT,
	MODULE_SCOPE_NEW_EXPORT_TEST_TEXT,
	MODULE_SCOPE_THROW_TEST_TEXT,
	MULTIPLY_FILE,
	MULTIPLY_TEXT,
	OLD_NAMES_TEST_TEXT,
	ONE_CASE_NAME,
	UNDEFINED_ASSERTION_TEST_TEXT,
} from '../../../test/base-red-lot-symbol.constants.ts'
import { presenceOf } from '../../../test/presence.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { BASE_RED_SCENARIO_TIMEOUT } from '../../../test/tdd-runners-base-red-workspace.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { runCaseOnBase } from './base-red.ts'
import { declarationOfManifest } from './package-declaration.ts'

import { describe, expect, it } from 'vitest'

import type { BaseRedVerdict } from './base-red.types.ts'

/**
 * Commits `committed` over the base package, writes `written` in the lot's tree, and runs the test file's case on the
 * base with the test file's dependencies the caller names (none: the default, the file alone).
 */
async function runOnBase(params: {
	committed?: Record<string, string>
	written: Record<string, string>
	dependencies?: readonly string[]
}): Promise<BaseRedVerdict> {
	const root = createVitestPackage({ files: { ...BASE_FILES, ...params.committed } })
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

describe(
	'runCaseOnBase: a failure at the base on a name the lot adds',
	{ timeout: BASE_RED_SCENARIO_TIMEOUT },
	() => {
		const HELPER_WRITTEN = {
			[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
			[HELPER_FILE]: HELPER_TEXT,
			[ADD_TEST_FILE]: HELPER_TEST_TEXT,
		}

		it('U1 a helper the test depends on reads a new export of a modified module and throws → refused, cannot judge, the evidence', async () => {
			const verdict = await runOnBase({ written: HELPER_WRITTEN, dependencies: [HELPER_FILE] })

			expect(verdict).toMatchObject({
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{ file: HELPER_FILE, target: ADD_FILE, names: ['multiply'], entirelyNew: false },
				],
			})
		})

		it('U2 the same without dependencies (the default: the test file alone) → refused, not cannot judge', async () => {
			const verdict = await runOnBase({ written: HELPER_WRITTEN })

			expect(verdict).toMatchObject({ kind: 'refused' })
			expect(verdict).not.toHaveProperty('cannotJudge')
			expect(verdict).not.toHaveProperty('evidence')
		})

		it('U3 the test file fails to load for a module the lot adds → cannot judge, the evidence of the added module', async () => {
			const verdict = await runOnBase({
				written: { [MULTIPLY_FILE]: MULTIPLY_TEXT, [ADD_TEST_FILE]: ADDED_MODULE_TEST_TEXT },
			})

			expect(verdict).toMatchObject({
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{ file: ADD_TEST_FILE, target: MULTIPLY_FILE, names: ['multiply'], entirelyNew: true },
				],
			})
		})

		it('U3b the test file fails to load on a new export of a modified module → cannot judge, the evidence', async () => {
			const verdict = await runOnBase({
				written: {
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[ADD_TEST_FILE]: MODULE_SCOPE_NEW_EXPORT_TEST_TEXT,
				},
			})

			expect(verdict).toMatchObject({
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{ file: ADD_TEST_FILE, target: ADD_FILE, names: ['multiply'], entirelyNew: false },
				],
			})
		})

		it('U4 a base module throws at load beside a named import of an added module → refused with that error, not cannot judge, no evidence', async () => {
			const verdict = await runOnBase({
				committed: { [CONFIG_FILE]: CONFIG_BASE_TEXT },
				written: {
					[CONFIG_FILE]: CONFIG_LOT_TEXT,
					[MULTIPLY_FILE]: MULTIPLY_TEXT,
					[ADD_TEST_FILE]: BROKEN_LOAD_TEST_TEXT,
				},
			})

			expect(verdict).toMatchObject({
				kind: 'refused',
				reason: expect.stringContaining('config broken on the base'),
			})
			expect(verdict).not.toHaveProperty('cannotJudge')
			expect(verdict).not.toHaveProperty('evidence')
		})

		it('U4b a module-scope throw of the test file on a new export of a modified module → refused as an error, not cannot judge, no evidence', async () => {
			const verdict = await runOnBase({
				written: {
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[ADD_TEST_FILE]: MODULE_SCOPE_THROW_TEST_TEXT,
				},
			})

			expect(verdict).toMatchObject({
				kind: 'refused',
				reason: expect.stringMatching(/^error \(not a red\).*multiply missing on the base/),
			})
			expect(verdict).not.toHaveProperty('cannotJudge')
			expect(verdict).not.toHaveProperty('evidence')
		})

		it('U5 an assertion on a new export read as undefined → a red, never converted', async () => {
			const verdict = await runOnBase({
				written: {
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[ADD_TEST_FILE]: UNDEFINED_ASSERTION_TEST_TEXT,
				},
			})

			expect(verdict).toMatchObject({ kind: 'red', failure: { kind: 'assertion' } })
			expect(verdict).not.toHaveProperty('cannotJudge')
		})

		it('U6 a name of a declined constants file the case reads → cannot judge, the evidence of both targets', async () => {
			const verdict = await runOnBase({
				committed: { [LIMITS_FILE]: LIMITS_BASE_TEXT },
				written: {
					[LIMITS_FILE]: LIMITS_LOT_TEXT,
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[ADD_TEST_FILE]: DECLINED_AND_NEW_EXPORT_TEST_TEXT,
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

		it('U8 a helper throws an error of its own on a new export of a modified module → cannot judge, the evidence', async () => {
			const verdict = await runOnBase({
				written: {
					[ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT,
					[HELPER_FILE]: HELPER_GUARD_TEXT,
					[ADD_TEST_FILE]: HELPER_TEST_TEXT,
				},
				dependencies: [HELPER_FILE],
			})

			expect(verdict).toMatchObject({
				kind: 'refused',
				cannotJudge: true,
				evidence: [
					{ file: HELPER_FILE, target: ADD_FILE, names: ['multiply'], entirelyNew: false },
				],
			})
		})

		it('U7 a case that reads old names only and throws its own TypeError → refused, no evidence', async () => {
			const verdict = await runOnBase({
				written: { [ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT, [ADD_TEST_FILE]: OLD_NAMES_TEST_TEXT },
			})

			expect(verdict).toMatchObject({ kind: 'refused' })
			expect(verdict).not.toHaveProperty('cannotJudge')
			expect(verdict).not.toHaveProperty('evidence')
		})

		it('U9 a case the base ran and failed says so, one it cannot judge does not', async () => {
			const unjudged = await runOnBase({ written: HELPER_WRITTEN, dependencies: [HELPER_FILE] })
			const judged = await runOnBase({
				written: { [ADD_FILE]: ADD_KEPT_AND_MULTIPLY_TEXT, [ADD_TEST_FILE]: OLD_NAMES_TEST_TEXT },
			})

			expect(unjudged).toMatchObject({ kind: 'refused', cannotJudge: true })
			expect(unjudged).not.toHaveProperty('failedOnBase')
			expect(judged).toMatchObject({ kind: 'refused', failedOnBase: true })
			expect(judged).not.toHaveProperty('cannotJudge')
		})
	},
)
