/**
 * `runGateSteps` and a step that runs the cli's source (`node src/cli.ts`): in the cli's own package it runs as the
 * cli running the gate, in any other package as written, and its gate command hash holds it as written.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { hashGateCommand, hashedStepOf } from '../gate-records/check-key.ts'
import { CLI_PACKAGE } from '../skills/cli-invocations.constants.ts'
import { runGateSteps } from './run-gate.ts'

import { describe, expect, it } from 'vitest'

import type { PackageJson } from '../package-json.types.ts'
import type { GateStep } from './gate-config.types.ts'

const SOURCE_ENTRY = 'src/cli.ts'
const SOURCE_RECORD = 'source-record.txt'
const STAND_IN = 'stand-in.mjs'
const STAND_IN_RECORD = 'stand-in-record.txt'
const CLI_PACKAGE_JSON: PackageJson = { name: CLI_PACKAGE, scripts: {} }
const OTHER_PACKAGE_JSON: PackageJson = { name: 'demo', scripts: {} }
const UNRESOLVED_MESSAGE = 'the running cli cannot be found'

/** A script that writes its own argv (after the script path) to `record`, then exits 0. */
function recordingScript(record: string): string {
	return [
		"import { writeFileSync } from 'node:fs'",
		`writeFileSync(${JSON.stringify(record)}, process.argv.slice(2).join(' '))`,
		'process.exit(0)',
		'',
	].join('\n')
}

/** A root holding the source entry and a stand-in for the running cli, each writing its own record beside it. */
function createRoot(): { root: string; resolveOwnCommand: () => string[] } {
	const root = temporaryFolder('dialecte-source-step-')
	const standIn = join(root, STAND_IN)
	writeFileSync(standIn, recordingScript(join(root, STAND_IN_RECORD)))
	return { root, resolveOwnCommand: () => [process.execPath, standIn] }
}

/** The same root with its source entry written. */
function createRootWithSource(): ReturnType<typeof createRoot> {
	const created = createRoot()
	const entry = join(created.root, SOURCE_ENTRY)
	// the gate decides from the packageJson parameter; the file only makes the folder a package
	writeFileSync(join(created.root, 'package.json'), '{}')
	makeFolderOf(entry)
	writeFileSync(entry, recordingScript(join(created.root, SOURCE_RECORD)))
	return created
}

/** Creates the folder of `file`. */
function makeFolderOf(file: string): void {
	mkdirSync(dirname(file), { recursive: true })
}

/** What a record file holds, or `undefined` when it was never written. */
function recordOf(path: string): string | undefined {
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/** The records of the stand-in and of the source entry. */
function recordsIn(root: string): { standIn?: string; source?: string } {
	return {
		standIn: recordOf(join(root, STAND_IN_RECORD)),
		source: recordOf(join(root, SOURCE_RECORD)),
	}
}

function failWithUnresolved(): string[] {
	throw new Error(UNRESOLVED_MESSAGE)
}

describe(
	'runGateSteps with a step that runs the cli source',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it("in the cli's own package, a listed rules step that runs the cli's source -> it runs as the cli running the gate, its other words kept", async () => {
			const { root, resolveOwnCommand } = createRootWithSource()
			const steps: GateStep[] = [{ name: 'rules', run: 'node src/cli.ts rules' }]

			await runGateSteps({ root, steps, packageJson: CLI_PACKAGE_JSON, resolveOwnCommand })

			expect(recordsIn(root)).toEqual({ standIn: 'rules', source: undefined })
		})

		it("in the cli's own package, a ci check step mirrored from the CI check job that runs the cli's source -> it runs as the cli running the gate", async () => {
			const { root, resolveOwnCommand } = createRootWithSource()
			const steps: GateStep[] = [
				{ name: 'ci check', run: 'node src/cli.ts ci check', fromCi: true },
			]

			await runGateSteps({ root, steps, packageJson: CLI_PACKAGE_JSON, resolveOwnCommand })

			expect(recordsIn(root)).toEqual({ standIn: 'ci check', source: undefined })
		})

		it("in another package, a step that runs that package's own source entry the same way -> it runs as written", async () => {
			const { root, resolveOwnCommand } = createRootWithSource()
			const steps: GateStep[] = [{ name: 'rules', run: 'node src/cli.ts rules' }]

			await runGateSteps({ root, steps, packageJson: OTHER_PACKAGE_JSON, resolveOwnCommand })

			expect(recordsIn(root)).toEqual({ standIn: undefined, source: 'rules' })
		})

		it("in the cli's own package, a step that runs the cli's source and a running cli that cannot be resolved -> the step fails with the resolver's message, the gate does not throw", async () => {
			const { root } = createRootWithSource()
			const steps: GateStep[] = [{ name: 'rules', run: 'node src/cli.ts rules' }]

			const results = await runGateSteps({
				root,
				steps,
				packageJson: CLI_PACKAGE_JSON,
				resolveOwnCommand: failWithUnresolved,
			})

			expect({
				status: results[0].status,
				tail: results[0].tail,
				records: recordsIn(root),
			}).toEqual({
				status: 'failed',
				tail: expect.stringContaining(UNRESOLVED_MESSAGE),
				records: { standIn: undefined, source: undefined },
			})
		})

		it("a step that runs the cli's source, run as the cli running the gate -> its record's command hash is the step's as written", async () => {
			const { root, resolveOwnCommand } = createRootWithSource()
			const steps: GateStep[] = [{ name: 'rules', run: 'node src/cli.ts rules' }]
			const hashBefore = hashGateCommand({ steps })

			const results = await runGateSteps({
				root,
				steps,
				packageJson: CLI_PACKAGE_JSON,
				resolveOwnCommand,
			})

			expect({
				hashed: hashedStepOf(results[0].step).slice(0, 2),
				hashAfter: hashGateCommand({ steps: results.map((result) => result.step) }),
			}).toEqual({
				hashed: ['rules', 'node src/cli.ts rules'],
				hashAfter: hashBefore,
			})
		})
	},
)
