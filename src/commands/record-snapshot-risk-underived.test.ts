/**
 * `lot snapshot` when the class cannot be derived (D26): the snapshot is still taken, no derived line is appended, and the
 * last output line warns. Split from record-snapshot-risk.test.ts, which holds the other `lot snapshot` risk cases.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { createStationLot } from '../../test/lot-station-workspace.ts'
import { git } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readRiskRecords } from '../lib/risk/risk-records.ts'
import { runRecordVerb } from './record.ts'

import { describe, expect, it } from 'vitest'

/** `lot snapshot <folder> --round <round>` run from `cwd`. */
function snapshotOf(params: { cwd: string; folder: string; round: number }) {
	return runRecordVerb({
		verb: 'snapshot',
		cwd: params.cwd,
		argv: [params.folder, '--round', String(params.round)],
		now: new Date('2026-11-13T09:00:00.000Z'),
	})
}

describe(
	'lot snapshot - a derivation that cannot run (D26)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a store lot whose base commit does not exist and whose repository has no base branch (no lot base, no fallback) -> the snapshot is taken, no derived line, a last warning line', () => {
			const lot = createStationLot({ repositoryIsWorktree: true })
			// no base branch: no lot base; the recorded commit does not exist: no fallback either
			git({ root: lot.cwd, args: ['branch', '-m', 'main', 'trunk'] })

			const result = snapshotOf({ cwd: lot.cwd, folder: lot.lotFolder, round: 1 })
			const lines = result.output.split('\n')

			expect({
				exitCode: result.exitCode,
				first: lines[0].startsWith('lot snapshot: round-1 - '),
				last: lines.at(-1)?.startsWith('! risk class not derived: '),
				lineCount: lines.length,
				derived: readRiskRecords({ folder: lot.lotFolder }).derived,
				taken: existsSync(join(lot.lotFolder, 'round-1.state')),
			}).toEqual({ exitCode: 0, first: true, last: true, lineCount: 2, derived: [], taken: true })
		})
	},
)
