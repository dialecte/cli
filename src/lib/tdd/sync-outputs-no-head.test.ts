import { spawnSync } from 'node:child_process'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { SYNC_SKILLS_FOLDER, SYNCED_SKILL } from '../../../test/sync-outputs-workspace.constants.ts'
import { writeManifest } from '../../../test/sync-outputs-workspace.ts'
import { readSyncOutputs } from './tdd-files.ts'

import { describe, expect, it } from 'vitest'

describe('readSyncOutputs without a commit', () => {
	it('a repository with no commit yet and a sync manifest on disk → no throw, nothing tracked, the manifest paths owned', () => {
		const root = temporaryFolder('dialecte-unborn-')
		// dialecte-allow raw-git-repository: a repository with no commit, which the scratch helpers never make
		spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: root })
		writeManifest({ root, folder: SYNC_SKILLS_FOLDER, installed: [SYNCED_SKILL] })

		expect(() => readSyncOutputs(root)).not.toThrow()
		const outputs = readSyncOutputs(root)
		expect([...outputs.tracked]).toEqual([])
		expect(outputs.owned).toEqual([`${SYNC_SKILLS_FOLDER}/${SYNCED_SKILL}`])
	})
})

describe('readSyncOutputs outside a work tree', () => {
	it('a plain folder outside any git work tree with a sync manifest on disk → throws', () => {
		const root = temporaryFolder('dialecte-no-repository-')
		writeManifest({ root, folder: SYNC_SKILLS_FOLDER, installed: [SYNCED_SKILL] })

		expect(() => readSyncOutputs(root)).toThrow()
	})

	it('a bare repository folder with a sync manifest on disk → throws', () => {
		const root = temporaryFolder('dialecte-bare-repository-')
		// dialecte-allow raw-git-repository: a bare repository, which has no work tree and which the scratch helpers never make
		spawnSync('git', ['init', '-q', '--bare'], { cwd: root })
		writeManifest({ root, folder: SYNC_SKILLS_FOLDER, installed: [SYNCED_SKILL] })

		expect(() => readSyncOutputs(root)).toThrow()
	})
})
