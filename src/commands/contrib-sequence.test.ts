/**
 * `contrib` numbers its record under the gate sequence's hold: a hold refused after the rows leaves the run off
 * record (exit 1), and in a lot's worktree a given store other than the repository's runs nothing.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { readRecordFile } from '../../test/gate-records.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { CONTRIB_RECORD_FILE } from '../../test/scratch-contrib.constants.ts'
import { counterStep, createContribPackage } from '../../test/scratch-contrib.ts'
import { createScratchRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { commonGitDirOf } from '../../test/scratch-tree.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import {
	GATE_SEQUENCE_FILE,
	GATE_SEQUENCE_LOT_STORE,
} from '../lib/gate-records/gate-sequence.constants.ts'
import { shellQuote } from '../lib/shell-quote.ts'
import { runContrib } from './contrib.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GateRecord } from '../lib/gate-records/gate-records.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The line a run whose record is not numbered ends with. */
const NOT_ON_RECORD = 'this run is not on record'

/** The contrib record of the worktree `root`; undefined when there is none. */
function contribRecordOf(root: string): GateRecord | undefined {
	return readRecordFile<GateRecord>({ root, name: CONTRIB_RECORD_FILE })
}

describe(
	'contrib: a record numbered under the hold',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('C-1: the counter damaged, every row green → exit 1, the run said not on record, no contrib record', async () => {
			const counter = join(temporaryFolder('contrib-sequence-'), 'runs')
			const root = createContribPackage({ steps: [counterStep({ counter, name: 'docs' })] })
			writeFileSync(join(commonGitDirOf(root), GATE_SEQUENCE_FILE), 'abc')

			const result = await runContrib({ cwd: root, argv: [] })

			expect({
				exitCode: result.exitCode,
				notOnRecord: result.output.includes(NOT_ON_RECORD),
				record: contribRecordOf(root),
			}).toEqual({ exitCode: 1, notOnRecord: true, record: undefined })
		})

		it("C-2: another repository's common dir given as the check store, contrib in a lot's worktree → exit 1, refused, nothing run, no contrib record", async () => {
			const marker = join(temporaryFolder('contrib-sequence-marker-'), 'ran')
			const lot = createStepLot({
				contribSteps: [{ name: 'docs', run: `touch ${shellQuote(marker)}` }],
			})
			const other = commonGitDirOf(createScratchRepository({ 'src/a.ts': 'export {}\n' }))

			const result = await runContrib({ cwd: lot.worktree, argv: [], checkStore: other })

			expect({
				exitCode: result.exitCode,
				refused: result.output.includes(GATE_SEQUENCE_LOT_STORE),
				nothingRun: result.output.includes('nothing run'),
				ran: existsSync(marker),
				record: contribRecordOf(lot.worktree),
			}).toEqual({ exitCode: 1, refused: true, nothingRun: true, ran: false, record: undefined })
		})
	},
)
