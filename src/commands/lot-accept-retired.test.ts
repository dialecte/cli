/**
 * `lot accept` of a case put back under a retired name: its retired red is no red, so the lane accepts it on the base's
 * verdict and a person accepts it, each writing an accept line to the lot store.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { laneAcceptA4, passingReaddedLotOf, personAcceptA4 } from '../../test/retire-lot-readded.ts'
import { A4_LABEL } from '../../test/retire-lot.constants.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The kind and evidence of each store line of A4 in the lot store's accept file, oldest first. */
function a4AcceptLinesOf(stranded: StrandedLot): Array<[string, string]> {
	const path = join(stranded.lot.lotFolder, STORE_FILES.accepts)
	if (!existsSync(path)) return []
	return readFileSync(path, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => JSON.parse(line) as { kind: string; case: string; evidence?: string })
		.filter((line) => line.case === A4_LABEL)
		.map((line) => [line.kind, line.evidence ?? ''])
}

type Row = {
	row: string
	accept: (stranded: StrandedLot) => Promise<CommandResult>
	/** The kind and evidence of the accept lines of A4 that must stand. */
	lines: Array<[string, string]>
}

describe(
	'lot accept of a case put back under a retired name',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each<Row>([
			{
				row: 'L1: A4 re-added (same body, passing on the base), lane lot accept in the worktree after the retirement → exit 0, an accept line on the base',
				accept: (stranded) => laneAcceptA4({ stranded }),
				lines: [['accept', 'base']],
			},
			{
				row: 'L2: the same through the person accept → exit 0, an accept line signed by the person',
				accept: (stranded) => personAcceptA4({ stranded }),
				lines: [['accept', 'person']],
			},
		])('$row', async ({ accept, lines }) => {
			const stranded = await passingReaddedLotOf()

			const result = await accept(stranded)

			expect({
				exitCode: result.exitCode,
				lines: a4AcceptLinesOf(stranded),
			}).toEqual({ exitCode: 0, lines })
		})
	},
)
