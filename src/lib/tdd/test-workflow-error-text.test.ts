/** A workflow reader quotes nothing of the workflow it reads: no parse fault text, no YAML warning. */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { CLI_SURFACE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { readCiTestProjects } from './ci-test-projects.ts'

import { describe, expect, it } from 'vitest'

/** A workflow holding a tag no schema knows, its value a fake one: it parses, with a warning. */
const TAGGED_WORKFLOW = 'env: !!FAKE x\n'

/** The same tag in a ci.yml that lands through the merge queue: it reads as CI-first only when it parses. */
const TAGGED_QUEUE_WORKFLOW = `on: merge_group\n${TAGGED_WORKFLOW}jobs:\n  ci-ok: {}\n`

/** A scratch folder holding one workflow of that name and text. */
function folderWithWorkflow(params: { file: string; text: string }): string {
	const root = temporaryFolder('dialecte-workflow-error-text-')
	writeFiles({ root, files: { [`.github/workflows/${params.file}`]: params.text } })
	return root
}

/** The specifier of a source, relative to this folder, as a node child imports it. */
function sourceOf(file: string): string {
	return JSON.stringify(pathToFileURL(join(import.meta.dirname, file)).href)
}

/** Runs `script` in a node child, which is where node prints a warning. */
function runInChild(params: { root: string; script: string }): unknown {
	const run = spawnSync(process.execPath, ['--input-type=module', '--eval', params.script], {
		cwd: params.root,
		encoding: 'utf8',
	})
	return { status: run.status, stdout: run.stdout, stderr: run.stderr }
}

function projectsOver(text: string): unknown {
	const root = folderWithWorkflow({ file: '_test.yml', text })

	return readCiTestProjects({ root, packageJson: {} })
}

function projectsInChild(): unknown {
	const root = folderWithWorkflow({ file: '_test.yml', text: TAGGED_WORKFLOW })
	const script = `import { readCiTestProjects } from ${sourceOf('ci-test-projects.ts')}
process.stdout.write(JSON.stringify(readCiTestProjects({ root: process.cwd(), packageJson: {} })))`

	return runInChild({ root, script })
}

function landingFlowInChild(): unknown {
	const root = folderWithWorkflow({ file: 'ci.yml', text: TAGGED_QUEUE_WORKFLOW })
	const script = `import { landingFlowOf } from ${sourceOf('../landing/flow.ts')}
process.stdout.write(landingFlowOf(process.cwd()))`

	return runInChild({ root, script })
}

describe(
	'a workflow reader over a workflow it cannot read cleanly',
	{ timeout: CLI_SURFACE_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; observe: () => unknown; expected: unknown }>([
			{
				name: 'T1: a test workflow with an alias not set, the CI projects → all, the kind',
				observe: () => projectsOver('a: *FAKE\n'),
				expected: {
					kind: 'all',
					reason: '.github/workflows/_test.yml does not parse as YAML: YAML alias not set',
				},
			},
			{
				name: 'T2: a test workflow with a YAML syntax error, the CI projects → all, the kind and place',
				observe: () => projectsOver('a: @FAKE\n'),
				expected: {
					kind: 'all',
					reason:
						'.github/workflows/_test.yml does not parse as YAML: YAML syntax error at line 1, column 4',
				},
			},
			{
				name: 'T3: a test workflow parsing with a warning, the CI projects → no jobs, standard error empty',
				observe: projectsInChild,
				expected: {
					status: 0,
					stdout: '{"kind":"all","reason":".github/workflows/_test.yml holds no jobs"}',
					stderr: '',
				},
			},
			{
				name: 'T4: a ci.yml parsing with a warning, the landing flow → CI-first, standard error empty',
				observe: landingFlowInChild,
				expected: { status: 0, stdout: 'ci-first', stderr: '' },
			},
		])('$name', ({ observe, expected }) => {
			const observed = observe()

			expect(observed).toEqual(expected)
		})
	},
)
