/** The lot worktree a row of the print table runs in when its verb answers only in a lot's own worktree. */
import { join } from 'node:path'

import { ownLotFolderOf } from '../src/lib/design/design-gate.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { FORGED_WORD } from './print-table.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import { createLotVitestPackage } from './tdd-store-lot-package.ts'

/** A lot's worktree holding one recorded run whose argument and output hold the forged value. */
export function lotWithForgedRun(): string {
	const { root } = createLotVitestPackage()
	const lotFolder = ownLotFolderOf({ cwd: root })
	if (lotFolder === undefined) throw new Error('the scratch worktree is no lot')
	const record = {
		schema: 1,
		run: 1,
		package: '',
		verb: 'red',
		argv: ['red', FORGED_WORD],
		at: new Date(0).toISOString(),
		durationMs: 0,
		exit: 0,
		steps: [],
		output: [FORGED_WORD],
	}
	writeFiles({
		root: join(lotFolder, STORE_FILES.tddRuns),
		files: { '1.json': `${JSON.stringify(record)}\n` },
	})
	return root
}
