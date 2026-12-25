/**
 * The floor's hint in a linked worktree of the cli repository names the main checkout's build, the one cli the
 * self-judge guard lets judge that repository; no update of the running checkout is offered where the guard would
 * refuse it in a folder of the invocation: guard and hint never contradict.
 */
import { join } from 'node:path'

import {
	ABOVE_VERSION,
	LOT_FULL_NAME,
	OWN_VERSION,
	PACKAGE_NAME,
} from '../../../test/cli-floor-workspace.constants.ts'
import { addFloorLot, createFloorStart, isolateState } from '../../../test/cli-floor-workspace.ts'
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
			`run the main checkout’s build: node ${workspace.main}/dist/cli.js tdd … (npm run build in ${workspace.main} first)`,
		])
	})
})

describe('floorRefusalOf: the update of the running checkout', () => {
	afterEach(function restoreEnvironment() {
		vi.unstubAllEnvs()
	})

	it('F2 worktree A’s sources in worktree A, a lot of another repository pinning a higher cli -> no update offered, the guard would refuse it', () => {
		isolateState()
		const workspace = createSelfJudgeWorkspace()
		const invokedPath = join(workspace.worktreeA, 'src', 'cli.ts')
		const manifest = `${JSON.stringify({ name: PACKAGE_NAME, devDependencies: { '@dialecte/cli': `^${ABOVE_VERSION}` } }, null, 2)}\n`
		const start = createFloorStart({ manifest })
		addFloorLot({ start, repository: start.repository })

		const lines = floorRefusalOf({
			cwd: workspace.worktreeA,
			argv: ['status', LOT_FULL_NAME],
			command: 'lot',
			running: { version: OWN_VERSION, invokedPath, realPath: invokedPath },
		})

		expect(lines).toEqual([
			`lot: this cli is @dialecte/cli ${OWN_VERSION}, started as ${invokedPath}, older than ${ABOVE_VERSION} that ${start.repository} asks for (devDependencies @dialecte/cli ^${ABOVE_VERSION} at main); nothing done`,
			`fix: run npm install in ${start.repository}`,
		])
	})
})
