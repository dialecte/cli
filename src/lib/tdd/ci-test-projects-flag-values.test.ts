/** `readCiTestProjects`: a CI step with a value flag beside `--project` still names its project. */
import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { readCiTestProjects } from './ci-test-projects.ts'

import { describe, expect, it } from 'vitest'

const WORKFLOW_PATH = '.github/workflows/_test.yml'

/** A test workflow of one job whose only test step runs `run`. */
function oneStepWorkflow(run: string): string {
	return [
		'name: _test',
		'',
		'on:',
		'  workflow_call:',
		'',
		'jobs:',
		'  test:',
		'    runs-on: ubuntu-24.04',
		'    steps:',
		'      - name: Run Tests',
		`        run: ${run}`,
		'',
	].join('\n')
}

describe('readCiTestProjects: a value flag beside --project', () => {
	it('npx vitest run --project node --test-timeout 5000 → projects [node]', () => {
		const root = temporaryFolder('dialecte-ci-projects-')
		writeFiles({
			root,
			files: {
				'package.json': `${JSON.stringify({ name: 'demo' })}\n`,
				[WORKFLOW_PATH]: oneStepWorkflow('npx vitest run --project node --test-timeout 5000'),
			},
		})

		expect(readCiTestProjects({ root, packageJson: { name: 'demo' } })).toEqual({
			kind: 'projects',
			names: ['node'],
			source: expect.stringContaining(WORKFLOW_PATH),
		})
	})
})
