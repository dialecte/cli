/**
 * The card's tdd "to read" list and a retirement: each retirement of a red is listed with its case, who retired it and
 * why, and the head counts it.
 */
import { writeFileSync } from 'node:fs'

import { gitPathOf } from '../../../test/gate-records.ts'
import { headOf } from '../../../test/mutation-hooks.ts'
import { noRepositoryCli } from '../../../test/repository-cli-probe.ts'
import {
	A4_LABEL,
	A4B_LABEL,
	RETIRE_PERSON,
	RETIRE_REASON,
	SUM_LABEL,
} from '../../../test/retire-lot.constants.ts'
import { retireByHand, strandedLotOf } from '../../../test/retire-lot.ts'
import { FULL_RECORD_FILE } from '../../../test/scratch-checks.constants.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { computeStateHash } from '../gate-records/state-hash.ts'
import { RETIRED_TO_READ_LABEL } from '../tdd/retired-reds.constants.ts'
import { buildHandoverCard } from './handover-card.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../../test/retire-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The gate record of the lot's tree whose tdd step judged its two cases, as the card reads it. */
function writeJudgedRecord(stranded: StrandedLot): void {
	const root = stranded.lot.worktree
	writeFileSync(
		gitPathOf({ root, name: FULL_RECORD_FILE }),
		JSON.stringify({
			mode: 'full',
			at: new Date().toISOString(),
			head: headOf(root),
			stateHash: computeStateHash(root),
			steps: [
				{
					name: 'tdd',
					status: 'passed',
					counts: {},
					cases: [
						{ label: SUM_LABEL, status: 'unchanged' },
						{ label: A4B_LABEL, status: 'accepted' },
					],
				},
			],
		}),
	)
}

/** The card's tdd lines as plain text, each with its runs of blanks folded to one. */
function tddTextOf(stranded: StrandedLot): string[] {
	const root = stranded.lot.worktree
	const card = buildHandoverCard({
		root,
		folder: temporaryFolder('dialecte-retired-card-'),
		branch: 'main',
		head: headOf(root),
		notes: undefined,
		lots: [],
		commits: [],
		probe: noRepositoryCli,
	})
	return (card.tdd ?? []).map((line) => line.text.replace(/\s+/g, ' ').trim())
}

const TITLE = A4_LABEL.split('::')[1] ?? ''
const FILE = A4_LABEL.split('::')[0] ?? ''

describe(
	'the hand-over card with the retirements of the lot store',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				row: 'K1: the lot after the retirement of A4 → the tdd to-read list names the retirement (case, who, why) and the head counts it',
				head: `1 ${RETIRED_TO_READ_LABEL}`,
			},
		])('$row', async ({ head }) => {
			const stranded = await strandedLotOf({ accepted: true })
			retireByHand({ stranded })
			writeJudgedRecord(stranded)

			const lines = tddTextOf(stranded)

			const entries = lines.filter(
				(line) =>
					line.startsWith(`${RETIRED_TO_READ_LABEL} `) &&
					[FILE, TITLE, `(${RETIRE_PERSON}: ${RETIRE_REASON})`].every((part) =>
						line.includes(part),
					),
			)
			expect({ head: lines.filter((line) => line === head), entries: entries.length }).toEqual({
				head: [head],
				entries: 1,
			})
		})
	},
)
