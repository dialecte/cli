/**
 * The record a station end carries of the ledger (FRZ-W): `ledgerEntries`, the number of entries the worktree ledger
 * held, and `ledgerTail`, the hash of the compact stringified last entry (absent with no entry); a retry of an end whose
 * record differs from the first is read as the same end.
 */
import { readFileSync } from 'node:fs'

import {
	appendLedger,
	createFrozenEditLot,
	endRun,
	ledgerEntriesOf,
	refreezeEntry,
	startStep,
} from '../../test/frozen-edit-lot.ts'
import { recordWalkUpTo } from '../../test/lot-station-workspace.ts'
import { eventsOf } from '../../test/lot-station-workspace.ts'
import {
	createStationTreeLot,
	rawEndLines,
	recordAnchorEndOf,
} from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runningJudge } from '../lib/judge/running-judge.ts'
import { hashText, ledgerPath } from '../lib/tdd/tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

/** The last entry the worktree's ledger file holds, as it is stored. */
function storedTailOf(worktree: string): unknown {
	const ledger = JSON.parse(readFileSync(ledgerPath(worktree), 'utf8')) as { entries: unknown[] }
	return ledger.entries.at(-1)
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'lot station end: the ledger record (FRZ-W R1, R2)',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('R1: a station end after a ledger of two entries carries their count and the fingerprint of the last', () => {
			const lot = createFrozenEditLot()
			const [, last] = ledgerEntriesOf({ lot })

			recordAnchorEndOf({ lot, verdict: 'approve' })
			const [end] = rawEndLines({ lot }).slice(-1)
			const stored = storedTailOf(lot.worktree)

			expect({
				stored,
				ledgerEntries: end?.ledgerEntries,
				ledgerTail: end?.ledgerTail,
			}).toEqual({
				stored: { ...last, package: '', judge: runningJudge() },
				ledgerEntries: 2,
				ledgerTail: hashText(JSON.stringify(stored)),
			})
		})

		it('R1: a station end with no ledger file carries a count of 0 and no fingerprint', () => {
			const lot = createStationTreeLot()
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })

			recordAnchorEndOf({ lot, verdict: 'approve' })
			const [end] = rawEndLines({ lot }).slice(-1)

			expect({
				ledgerEntries: end?.ledgerEntries,
				hasTail: end !== undefined && 'ledgerTail' in end,
			}).toEqual({ ledgerEntries: 0, hasTail: false })
		})

		it('R2: a retried end whose ledger grew since the first reads as the same end -> already, one end kept', () => {
			const lot = createFrozenEditLot()
			recordAnchorEndOf({ lot, verdict: 'approve' })
			const run = startStep({ lot, name: 'implementer' })
			const words = ['--event', 'ledger-record-end']
			const first = endRun({ lot, name: 'implementer', run, words })
			const [recorded] = rawEndLines({ lot }).slice(-1)
			appendLedger({ lot, entries: [refreezeEntry({ lot, files: [] })] })
			const before = eventsOf(lot).length

			const retried = endRun({ lot, name: 'implementer', run, words })

			expect({
				first: first.exitCode,
				ledgerEntries: recorded?.ledgerEntries,
				retried: {
					exitCode: retried.exitCode,
					output: retried.output,
				},
				written: eventsOf(lot).length - before,
			}).toEqual({
				first: 0,
				ledgerEntries: 2,
				retried: {
					exitCode: 0,
					output: `lot station: ${lot.name} implementer end: already recorded, run ${run}`,
				},
				written: 0,
			})
		})
	},
)
