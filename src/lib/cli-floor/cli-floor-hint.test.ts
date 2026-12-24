/**
 * The floor's hint in a linked worktree of the cli repository names the main checkout's build, the one cli the
 * self-judge guard lets judge that repository: guard and hint never contradict.
 */
import { join } from 'node:path'

import { ABOVE_VERSION, OWN_VERSION } from '../../../test/cli-floor-workspace.constants.ts'
import { isolateState } from '../../../test/cli-floor-workspace.ts'
import { createSelfJudgeWorkspace } from '../../../test/self-judge-workspace.ts'
import { floorRefusalOf } from './cli-floor.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

describe('floorRefusalOf: the hint of a floor of source own', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	it('F1 a floor of source own read in a linked worktree -> the hint names the main checkout’s build', () => {
		isolateState()
		const workspace = createSelfJudgeWorkspace({ version: ABOVE_VERSION })
		const invokedPath = join(workspace.worktreeA, 'src', 'cli.ts')

		const lines = floorRefusalOf({
			cwd: workspace.worktreeA,
			argv: ['red'],
			command: 'tdd',
			running: { version: OWN_VERSION, invokedPath, realPath: invokedPath },
		})

		expect(lines).toEqual([
			`tdd: this cli is @dialecte/cli ${OWN_VERSION}, started as ${invokedPath}, older than ${ABOVE_VERSION} that ${workspace.worktreeA} asks for (its package.json version at main); nothing done`,
			`run the main checkout’s build: node ${workspace.main}/dist/cli.js tdd …`,
			`or update that checkout: git -C ${workspace.worktreeA} pull`,
		])
	})
})
