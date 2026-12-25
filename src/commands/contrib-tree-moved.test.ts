/** `dialecte contrib` records nothing for a tree that moved while its steps ran, as the commit hook does: exit 1, no record. */
import { readRecordFile } from '../../test/gate-records.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { CONTRIB_RECORD_FILE } from '../../test/scratch-contrib.constants.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import { runContrib } from './contrib.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GateRecord } from '../lib/gate-records/gate-records.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('contrib records only the tree it judged', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('a contrib step that edits a tracked file (draftCheckedRun) → exit 1, no contrib record', async () => {
		const lot = createStepLot({
			contribSteps: [{ name: 'edits', run: 'printf x >> src/a.ts' }],
			files: { 'src/a.ts': 'export {}\n' },
		})

		const result = await runContrib({ cwd: lot.worktree, argv: [] })

		expect({
			exitCode: result.exitCode,
			record: readRecordFile<GateRecord>({ root: lot.worktree, name: CONTRIB_RECORD_FILE }),
		}).toEqual({ exitCode: 1, record: undefined })
	})
})
