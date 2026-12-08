/**
 * `runGateSteps` and a step that runs an npm script (`npm run <script>`): in the cli's own package a script whose body
 * is one cli self-call runs as the cli running the gate; any other runs as written, a script that runs another npm
 * script naming itself on its line; in another package every step runs as written, with no note.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { CLI_PACKAGE } from '../skills/cli-invocations.constants.ts'
import { NESTED_NPM_NOTE } from './gate-config.constants.ts'
import { runGateSteps } from './run-gate.ts'

import { describe, expect, it } from 'vitest'

import type { PackageJson } from '../package-json.types.ts'
import type { GateStep } from './gate-config.types.ts'

const SOURCE_ENTRY = 'src/cli.ts'
const SOURCE_RECORD = 'source-record.txt'
const STAND_IN = 'stand-in.mjs'
const STAND_IN_RECORD = 'stand-in-record.txt'
const OTHER_SCRIPT = 'other.mjs'
const OTHER_RECORD = 'other-record.txt'
const SKILLS_CHECK_BODY = 'node src/cli.ts skills check'

/** A script that writes its own argv (after the script path) to `record`, then exits 0. */
function recordingScript(record: string): string {
	return [
		"import { writeFileSync } from 'node:fs'",
		`writeFileSync(${JSON.stringify(record)}, process.argv.slice(2).join(' '))`,
		'process.exit(0)',
		'',
	].join('\n')
}

/**
 * A root holding the source entry, another script and a stand-in for the running cli, each writing its own record
 * beside it. Its package.json on disk is `packageJson`, so a step that runs as written really runs its npm script.
 */
function createRoot(packageJson: PackageJson): { root: string; resolveOwnCommand: () => string[] } {
	const root = temporaryFolder('dialecte-npm-script-step-')
	const standIn = join(root, STAND_IN)
	writeFileSync(standIn, recordingScript(join(root, STAND_IN_RECORD)))
	writeFileSync(join(root, OTHER_SCRIPT), recordingScript(join(root, OTHER_RECORD)))
	writeFileSync(join(root, 'package.json'), JSON.stringify(packageJson))
	const entry = join(root, SOURCE_ENTRY)
	mkdirSync(dirname(entry), { recursive: true })
	writeFileSync(entry, recordingScript(join(root, SOURCE_RECORD)))
	return { root, resolveOwnCommand: () => [process.execPath, standIn] }
}

/** What a record file holds, or `undefined` when it was never written. */
function recordOf(path: string): string | undefined {
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/** The records of the stand-in, of the source entry and of the other script. */
function recordsIn(root: string): { standIn?: string; source?: string; other?: string } {
	return {
		standIn: recordOf(join(root, STAND_IN_RECORD)),
		source: recordOf(join(root, SOURCE_RECORD)),
		other: recordOf(join(root, OTHER_RECORD)),
	}
}

/** Runs one step of the package and gives the root, its result and what the root's scripts recorded. */
async function runOneStep(params: {
	name: string
	scripts: Record<string, string>
	step: GateStep
}): Promise<{ note: string | undefined; records: ReturnType<typeof recordsIn> }> {
	const packageJson: PackageJson = { name: params.name, scripts: params.scripts }
	const { root, resolveOwnCommand } = createRoot(packageJson)
	const results = await runGateSteps({ root, steps: [params.step], packageJson, resolveOwnCommand })
	return { note: results[0].note, records: recordsIn(root) }
}

describe(
	'runGateSteps with a step that runs an npm script',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it("in the cli's own package, a listed step npm run skills:check whose script runs the cli's source -> it runs as the cli running the gate", async () => {
			const { records, note } = await runOneStep({
				name: CLI_PACKAGE,
				scripts: { 'skills:check': SKILLS_CHECK_BODY },
				step: { name: 'skills', run: 'npm run skills:check' },
			})

			expect({ records, note }).toEqual({
				records: { standIn: 'skills check', source: undefined, other: undefined },
				note: undefined,
			})
		})

		it('the same step mirrored from the CI check job -> it runs as the cli running the gate', async () => {
			const { records } = await runOneStep({
				name: CLI_PACKAGE,
				scripts: { 'skills:check': SKILLS_CHECK_BODY },
				step: { name: 'skills', run: 'npm run skills:check', fromCi: true },
			})

			expect(records).toEqual({ standIn: 'skills check', source: undefined, other: undefined })
		})

		it("in the cli's own package, an npm script step with arguments after a double dash whose script runs the cli's source -> the running cli gets the script's words then the arguments", async () => {
			const { records } = await runOneStep({
				name: CLI_PACKAGE,
				scripts: { 'skills:check': SKILLS_CHECK_BODY },
				step: { name: 'skills', run: 'npm run skills:check -- --json' },
			})

			expect(records).toEqual({
				standIn: 'skills check --json',
				source: undefined,
				other: undefined,
			})
		})

		it("in the cli's own package, an npm script that is no cli self-call, or a self-call with a second command or a pre script -> it runs as written", async () => {
			const step: GateStep = { name: 'skills', run: 'npm run skills:check' }
			const noSelfCall = await runOneStep({
				name: CLI_PACKAGE,
				scripts: { 'skills:check': `node ${OTHER_SCRIPT} skills check` },
				step,
			})
			const secondCommand = await runOneStep({
				name: CLI_PACKAGE,
				scripts: { 'skills:check': `${SKILLS_CHECK_BODY} && true` },
				step,
			})
			const preScript = await runOneStep({
				name: CLI_PACKAGE,
				scripts: { 'skills:check': SKILLS_CHECK_BODY, 'preskills:check': 'true' },
				step,
			})

			expect({
				noSelfCall: noSelfCall,
				secondCommand: secondCommand,
				preScript: preScript,
			}).toEqual({
				noSelfCall: {
					note: undefined,
					records: { standIn: undefined, source: undefined, other: 'skills check' },
				},
				secondCommand: {
					note: undefined,
					records: { standIn: undefined, source: 'skills check', other: undefined },
				},
				preScript: {
					note: undefined,
					records: { standIn: undefined, source: 'skills check', other: undefined },
				},
			})
		})

		it("in the cli's own package, an npm script whose body runs another npm script -> it runs as written, its line naming the script", async () => {
			const { note, records } = await runOneStep({
				name: CLI_PACKAGE,
				scripts: { check: 'npm run inner', inner: 'node src/cli.ts inner' },
				step: { name: 'check', run: 'npm run check' },
			})

			expect({ records, note }).toEqual({
				records: { standIn: undefined, source: 'inner', other: undefined },
				note: NESTED_NPM_NOTE.replace('{script}', 'check'),
			})
		})

		it("in another package, an npm script whose body runs that package's own source entry or another npm script -> it runs as written, with no note", async () => {
			const step: GateStep = { name: 'skills', run: 'npm run skills:check' }
			const ownSource = await runOneStep({
				name: 'demo',
				scripts: { 'skills:check': SKILLS_CHECK_BODY },
				step,
			})
			const nested = await runOneStep({
				name: 'demo',
				scripts: { 'skills:check': 'npm run inner', inner: 'node src/cli.ts inner' },
				step,
			})

			expect({ ownSource, nested }).toEqual({
				ownSource: {
					note: undefined,
					records: { standIn: undefined, source: 'skills check', other: undefined },
				},
				nested: {
					note: undefined,
					records: { standIn: undefined, source: 'inner', other: undefined },
				},
			})
		})
	},
)
