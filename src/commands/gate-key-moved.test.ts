/**
 * A plain gate records the tree it judged, as the commit hook does: a step that changes only another part of the check
 * key (here a linked `file:` dependency's folder, outside the tree) leaves the tree where it was, so the run exits 0
 * and its record is stored under that tree.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { WIRED_DEFAULT_SCRIPTS } from '../../test/rule-gaps-unwired.constants.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { countingStep, createCounter, runGateIn } from '../../test/scratch-checks.ts'
import { initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../test/scratch-tree.ts'
import { readTreeRecords } from '../lib/gate-records/check-store.ts'

import { describe, expect, it } from 'vitest'

describe('gate records the tree it judged', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('gate --fast whose step changes a linked dependency folder only (draftCheckedRun) → exit 0 and a record stored under the unchanged tree', async () => {
		const step = countingStep({ counter: createCounter(), edits: '../dep/changed.js' })
		const container = temporaryFolder('dialecte-linked-')
		const root = initializeRepository({
			root: join(container, 'app'),
			files: {
				'package.json': `${JSON.stringify({
					name: 'demo',
					scripts: WIRED_DEFAULT_SCRIPTS,
					devDependencies: { dep: 'file:../dep' },
					dialecte: { gate: { fast: [step] } },
				})}\n`,
				'.gitignore': 'node_modules\n',
			},
		})
		const dependency = join(container, 'dep')
		mkdirSync(dependency, { recursive: true })
		writeFileSync(join(dependency, 'package.json'), '{ "name": "dep" }\n')
		const tree = treeOfWorkingFiles(root)

		const result = await runGateIn({ cwd: root, argv: ['--fast'] })

		expect({
			exitCode: result.exitCode,
			sameTree: treeOfWorkingFiles(root) === tree,
			records: readTreeRecords({ root, tree }).length,
		}).toEqual({ exitCode: 0, sameTree: true, records: 1 })
	})
})
