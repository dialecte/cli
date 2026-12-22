/** `runGateSteps` and `recordGate`: a passed whole-suite vitest step records the projects its command selects. */
import { chmodSync } from 'node:fs'
import { join } from 'node:path'

import { recordGateOf } from '../../../test/gate-record-fixtures.ts'
import { readRecordFile } from '../../../test/gate-records.ts'
import { FULL_RECORD_FILE } from '../../../test/scratch-checks.constants.ts'
import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { runGateSteps } from './run-gate.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord } from '../gate-records/gate-records.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { GateStep } from './gate-config.types.ts'
import type { StepResult } from './gate.types.ts'

const FAKE_BIN = 'node_modules/.bin/vitest'
const PASSING = `#!/bin/sh
printf ' Test Files  1 passed (1)\\n      Tests  3 passed (3)\\n'
`
const FAILING = `#!/bin/sh
printf ' FAIL  |node| src/a.test.ts > group > one\\n Test Files  1 failed (1)\\n      Tests  1 failed | 2 passed (3)\\n'
exit 1
`
const NAMING_A_AND_B = `./${FAKE_BIN} run --project b --project a`
const TESTS: GateStep = { name: 'tests', run: NAMING_A_AND_B, counts: 'tests' }
const PACKAGE_JSON: PackageJson = {}

/** A package folder holding the stand-in vitest, which prints `script`'s output. */
function packageWith(params: { script: string; packageJson?: PackageJson }): string {
	const root = createScratchRepository({
		[FAKE_BIN]: params.script,
		...(params.packageJson && { 'package.json': JSON.stringify(params.packageJson) }),
	})
	chmodSync(join(root, FAKE_BIN), 0o755)
	return root
}

async function resultOf(params: {
	script: string
	step: GateStep
	packageJson?: PackageJson
}): Promise<StepResult | undefined> {
	const root = packageWith({ script: params.script, packageJson: params.packageJson })
	const [result] = await runGateSteps({
		root,
		steps: [params.step],
		packageJson: params.packageJson ?? PACKAGE_JSON,
	})
	return result
}

describe(
	'runGateSteps: the projects a passed whole-suite test step records',
	{ timeout: 30_000 },
	() => {
		it('a passed all step naming projects → its result lists them, sorted', async () => {
			await expect(resultOf({ script: PASSING, step: TESTS })).resolves.toMatchObject({
				status: 'passed',
				projects: ['a', 'b'],
			})
		})

		it('a passed all step running an npm script that names projects → its result lists them', async () => {
			const packageJson = { scripts: { 'test:all': NAMING_A_AND_B } }

			await expect(
				resultOf({
					script: PASSING,
					step: { name: 'tests', run: 'npm run test:all', counts: 'tests' },
					packageJson,
				}),
			).resolves.toMatchObject({ status: 'passed', projects: ['a', 'b'] })
		})

		it('a passed all step → its recorded step lists the projects', async () => {
			const root = packageWith({ script: PASSING })
			const results = await runGateSteps({
				root,
				steps: [TESTS],
				packageJson: PACKAGE_JSON,
			})

			recordGateOf({ root, mode: 'full', results })

			await expect(
				Promise.resolve().then(() =>
					readRecordFile<GateRecord>({
						root,
						name: FULL_RECORD_FILE,
					})?.steps.find((step) => step.name === 'tests'),
				),
			).resolves.toMatchObject({ status: 'passed', projects: ['a', 'b'] })
		})

		it('a changed step → records none', async () => {
			const result = await resultOf({
				script: PASSING,
				step: { ...TESTS, changedOnly: true },
			})

			expect(result).toMatchObject({ status: 'passed', selects: 'changed' })
			expect(result?.projects).toBeUndefined()
		})

		it('a scoped step → records none', async () => {
			const result = await resultOf({
				script: PASSING,
				step: { ...TESTS, scoped: true },
			})

			expect(result).toMatchObject({ selects: 'scoped' })
			expect(result?.projects).toBeUndefined()
		})

		it('a failed step → records none', async () => {
			const result = await resultOf({ script: FAILING, step: TESTS })

			expect(result).toMatchObject({ status: 'failed', selects: 'all' })
			expect(result?.projects).toBeUndefined()
		})
	},
)
