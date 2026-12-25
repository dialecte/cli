/**
 * A plain gate whose step changes only another part of the check key (here a linked `file:` dependency's folder,
 * outside the tree) leaves the tree where it was, so the run exits 0; its steps ran before the change, so the run is
 * drafted keyless: not stored for reuse, and the next identical run runs its steps again.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { WIRED_DEFAULT_SCRIPTS } from '../../test/rule-gaps-unwired.constants.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { countRuns, countingStep, createCounter, runGateIn } from '../../test/scratch-checks.ts'
import { initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { treeOfWorkingFiles } from '../../test/scratch-tree.ts'
import { readTreeRecords } from '../lib/gate-records/check-store.ts'

import { describe, expect, it } from 'vitest'

describe('gate records the tree it judged', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('gate --fast whose step changes a linked dependency folder only (draftCheckedRun) → exit 0, drafted keyless: not stored, the next run runs its steps again', async () => {
		const counter = createCounter()
		const step = countingStep({ counter, edits: '../dep/changed.js' })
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
		const recordsAfterFirst = readTreeRecords({ root, tree }).length
		const second = await runGateIn({ cwd: root, argv: ['--fast'] })

		expect({
			exitCode: result.exitCode,
			sameTree: treeOfWorkingFiles(root) === tree,
			recordsAfterFirst,
			secondReused: second.output.includes('(reused)'),
			stepRuns: countRuns(counter),
		}).toEqual({
			exitCode: 0,
			sameTree: true,
			recordsAfterFirst: 0,
			secondReused: false,
			stepRuns: 2,
		})
	})
})
