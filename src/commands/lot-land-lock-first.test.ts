import { recordingHost } from '../../test/land-lot.ts'
/**
 * `lot land` takes the lot's run lock before it reads or judges anything: a land started while another run holds the
 * lot answers the busy line even when the worktree holds an uncommitted change (which the land would refuse first
 * without the lock).
 */
import { commitOwn, startedLotOf } from '../../test/landing-lot.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { busyLineOf, holdRunLock } from '../../test/two-writers.ts'
import { runLotLand } from './lot-land.ts'

import { describe, expect, it } from 'vitest'

describe('lot land takes the run lock first', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot land of a lot holding an uncommitted change while another run holds it (runLotLand) → exit 1 with the busy line, not the commit-first refusal', async () => {
		const lot = startedLotOf()
		commitOwn({ lot, file: 'src/dataflow/own.ts' })
		writeFiles({ root: lot.worktree, files: { 'src/dataflow/uncommitted.ts': 'export {}\n' } })
		const held = holdRunLock({ lockFolder: lot.lotFolder })
		await held.ready
		const holder = held.holder()

		const result = runLotLand({
			cwd: lot.workspace.repository,
			argv: [lot.name],
			host: recordingHost().host,
		})
		await held.release()

		expect({ exitCode: result.exitCode, output: result.output }).toEqual({
			exitCode: 1,
			output: busyLineOf({ name: lot.name, pid: holder.pid ?? 0, started: holder.started ?? '' }),
		})
	})
})
