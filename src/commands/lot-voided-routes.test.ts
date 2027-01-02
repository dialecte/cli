/**
 * What the lot's own readers and verbs do after a person voids a red: an accept names no refusal of the voided red,
 * `tdd red` proves the case again on the lot base, an accept is open, and the card lists the retirement.
 */
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { writeRecordOf } from '../../test/gate-record-fixtures.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { headOf } from '../../test/mutation-hooks.ts'
import { noRepositoryCli } from '../../test/repository-cli-probe.ts'
import { A4_LABEL, RETIRE_PERSON } from '../../test/retire-lot.constants.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { personAcceptIn } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	VOIDED_ACCEPT_AT,
	VOIDED_ACCEPT_REASON,
	VOIDED_ACCEPTED_AT,
	VOIDED_GREEN_AT,
	VOIDED_RED_AGAIN_AT,
} from '../../test/voided-lot.constants.ts'
import { voidA4, voidedLotOf } from '../../test/voided-lot.ts'
import { computeStateHash } from '../lib/gate-records/state-hash.ts'
import { buildHandoverCard } from '../lib/handover/handover-card.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { linesOf } from '../lib/print/print.ts'
import { acceptEvidenceOf } from '../lib/tdd/accept-evidence.ts'
import { RETIRED_TO_READ_LABEL } from '../lib/tdd/retired-reds.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import {
	ACCEPT_EVIDENCE_NONE,
	PASSES_ON_BASE_TOO,
	PASSES_ON_LOT_BASE,
} from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StrandedLot } from '../../test/retire-lot.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** `lot accept` of A4 from the lot's worktree, the lane's form. */
function laneAccept(stranded: StrandedLot): Promise<CommandResult> {
	return lotCommand({
		cwd: stranded.lot.worktree,
		argv: ['accept', A4_LABEL, VOIDED_ACCEPT_REASON],
		now: VOIDED_ACCEPT_AT,
	})
}

/** The receipt of A4 written last. */
function lastReceiptOf(stranded: StrandedLot): TddReceipt | undefined {
	const ledger = readLedger(stranded.lot.worktree)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries
		.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
		.filter((receipt) => `${receipt.file}::${receipt.name}` === A4_LABEL)
		.at(-1)
}

/** The lines of a refused accept that say no run stands at this version. */
function noRunLinesOf(result: CommandResult): string[] {
	const noRun = fillMessage({ template: ACCEPT_EVIDENCE_NONE.noRun, values: { case: A4_LABEL } })
	return linesOf(result.output).filter((line) => line.includes(noRun))
}

describe('after a person voids a red', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it.each([
		{
			row: 'red on the lot base production, then revised to pass there',
			base: 'buggy' as const,
		},
		{
			row: "red for a real reason against the lot's own broken code, put right, revised",
			base: 'fixed' as const,
		},
	])(
		'$row → lot accept names tdd red and no voided refusal; tdd red refuses it as passing on the lot base; the accept is then taken and tdd green passes',
		async ({ base }) => {
			const stranded = await voidedLotOf({ revised: true, base })
			const voided = await voidA4({ stranded })

			const early = await laneAccept(stranded)
			await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: VOIDED_RED_AGAIN_AT })
			const refused = lastReceiptOf(stranded)
			const accepted = await laneAccept(stranded)
			await tddIn({ cwd: stranded.lot.worktree, argv: ['red'], now: VOIDED_ACCEPTED_AT })
			const green = await tddIn({
				cwd: stranded.lot.worktree,
				argv: ['green'],
				now: VOIDED_GREEN_AT,
			})

			expect({
				voided: voided.exitCode,
				early: [early.exitCode, noRunLinesOf(early).length],
				refused: [refused?.kind, refused?.reason, refused?.onLotBase],
				accepted: accepted.exitCode,
				green: green.exitCode,
			}).toEqual({
				voided: 0,
				early: [2, 1],
				refused: ['refused', PASSES_ON_BASE_TOO, true],
				accepted: 0,
				green: 0,
			})
		},
	)

	it("a person's accept right after the void, with no run → taken", async () => {
		const stranded = await voidedLotOf({ revised: true })
		await voidA4({ stranded })

		const exitCode = await personAcceptIn({
			lot: stranded.lot,
			testCase: A4_LABEL,
			reason: VOIDED_ACCEPT_REASON,
			now: VOIDED_ACCEPT_AT,
		})

		expect(exitCode).toBe(0)
	})

	it('the hand-over card lists the voided red beside the retirements, and the head counts it', async () => {
		const stranded = await voidedLotOf({ revised: true })
		await voidA4({ stranded })
		const root = stranded.lot.worktree
		writeRecordOf({
			root,
			record: {
				mode: 'full',
				at: new Date().toISOString(),
				head: headOf(root),
				stateHash: computeStateHash(root),
				steps: [{ name: 'tdd', status: 'passed', counts: {}, cases: [] }],
			},
		})

		const card = buildHandoverCard({
			root,
			folder: temporaryFolder('dialecte-voided-card-'),
			branch: 'main',
			head: headOf(root),
			notes: undefined,
			lots: [],
			commits: [],
			probe: noRepositoryCli,
		})
		const lines = (card.tdd ?? []).map((line) => line.text.replace(/\s+/g, ' ').trim())

		expect({
			head: lines.filter((line) => line.startsWith(`1 ${RETIRED_TO_READ_LABEL}`)).length,
			entries: lines.filter(
				(line) =>
					line.startsWith(`${RETIRED_TO_READ_LABEL} `) && line.includes(`(${RETIRE_PERSON}: `),
			).length,
		}).toEqual({ head: 1, entries: 1 })
	})
})

describe('acceptEvidenceOf after a person voids a red', () => {
	it('a base pass recorded before the voided red → no evidence: it names tdd red', () => {
		const file = 'src/add.test.ts'
		const name = 'add > one plus two → three'
		const label = `${file}::${name}`
		const recorded = { file, name, project: '', testFileHash: 'h1', productionHash: 'p' }
		const redAt = '2026-12-02T00:00:00.000Z'

		const evidence = acceptEvidenceOf({
			testCase: { file, name, project: '' },
			current: { caseHash: 'v1' },
			ledger: {
				version: 3,
				entries: [
					{
						...recorded,
						kind: 'refused',
						caseHash: 'v1',
						reason: PASSES_ON_LOT_BASE,
						onLotBase: true,
						at: '2026-12-01T00:00:00.000Z',
					},
					{ ...recorded, kind: 'red', caseHash: 'v2', at: redAt },
				],
			},
			storeLines: [],
			retired: [
				{
					case: label,
					redAt,
					through: redAt,
					reason: VOIDED_ACCEPT_REASON,
					by: RETIRE_PERSON,
					at: '2026-12-03T00:00:00.000Z',
				},
			],
		})

		expect(evidence).toEqual({
			none: fillMessage({ template: ACCEPT_EVIDENCE_NONE.noRun, values: { case: label } }),
		})
	})
})
