/** A workflow reader prints no YAML warning: node would print it with the source line. */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { CLI_SURFACE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'

import { describe, expect, it } from 'vitest'

/** A workflow holding a tag no schema knows, its value a fake one: it parses, with a warning. */
const TAGGED_WORKFLOW = 'on: push\nenv: !!FAKE x\njobs: {}\n'

/** The specifier of a source of this folder, as a node child imports it. */
function sourceOf(file: string): string {
	return JSON.stringify(pathToFileURL(join(import.meta.dirname, file)).href)
}

describe(
	'a workflow reader over a workflow that parses with a warning',
	{ timeout: CLI_SURFACE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'W1: testContractOf → standard error empty',
				script: `import { testContractOf } from ${sourceOf('ci-template.ts')}
testContractOf(${JSON.stringify(TAGGED_WORKFLOW)})`,
			},
			{
				name: 'W2: readCiCheckJob → standard error empty',
				script: `import { readCiCheckJob } from ${sourceOf('local-check-steps.ts')}
readCiCheckJob({ root: process.cwd() })`,
			},
		])('$name', ({ script }) => {
			const root = temporaryFolder('dialecte-workflow-warnings-')
			writeFiles({ root, files: { '.github/workflows/ci.yml': TAGGED_WORKFLOW } })

			const run = spawnSync(process.execPath, ['--input-type=module', '--eval', script], {
				cwd: root,
				encoding: 'utf8',
			})

			expect({ status: run.status, stderr: run.stderr }).toEqual({ status: 0, stderr: '' })
		})
	},
)
