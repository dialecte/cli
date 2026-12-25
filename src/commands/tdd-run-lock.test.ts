/**
 * `tdd red` and `tdd green` hold the lot's run lock for the whole run: a second one is refused at its start, before any
 * test runs or any record is written; a person's line and `lot status` never wait for a run. The run in progress is a
 * real second process that takes the lot's `run.lock`.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	LOT_ACCEPT_REASON,
	LOT_DOUBLE_CASE,
	LOT_PERSON,
} from '../../test/accept-standing-lot.constants.ts'
import { existingBehaviourLot } from '../../test/accept-standing-lot.ts'
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { busyLineOf, holdRunLock } from '../../test/two-writers.ts'
import { ledgerPath } from '../lib/tdd/tdd-files.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'

import { describe, expect, it } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

/** A real lot whose `tdd red` ran: its ledger exists, so `green` and an accept both have something to read. */
async function redLot(): Promise<RebuiltLot> {
	const lot = await existingBehaviourLot()
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	return lot
}

/** The ledger's text, or null while it is not written. */
function ledgerTextOf(worktree: string): string | null {
	return existsSync(ledgerPath(worktree)) ? readFileSync(ledgerPath(worktree), 'utf8') : null
}

/** The output read as JSON; the text itself when it is not JSON (a case then fails on its assertion, never on a parse). */
function jsonOrText(output: string): unknown {
	try {
		return JSON.parse(output) as unknown
	} catch {
		return output
	}
}

describe('tdd under the run lock', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it.each(['red', 'green'])(
		'tdd %s started while another run holds the lot (runTdd) → exit 1 with the busy line naming the holder, the ledger untouched',
		async (mode) => {
			const lot = await redLot()
			const ledgerBefore = ledgerTextOf(lot.worktree)
			const held = holdRunLock({ lockFolder: lot.lotFolder })
			await held.ready
			const holder = held.holder()

			const result = await tddIn({ cwd: lot.worktree, argv: [mode] })
			await held.release()

			expect({
				exitCode: result.exitCode,
				busy: result.output.includes(
					busyLineOf({
						name: basename(lot.lotFolder),
						pid: holder.pid ?? 0,
						started: holder.started ?? '',
					}),
				),
				ledgerUnchanged: ledgerTextOf(lot.worktree) === ledgerBefore,
			}).toEqual({ exitCode: 1, busy: true, ledgerUnchanged: true })
		},
	)

	it('tdd red --json started while another run holds the lot → exit 1 and the shared refusal document: the busy line as error, next null', async () => {
		const lot = await existingBehaviourLot()
		const held = holdRunLock({ lockFolder: lot.lotFolder })
		await held.ready
		const holder = held.holder()

		const result = await tddIn({ cwd: lot.worktree, argv: ['red', '--json'] })
		await held.release()

		expect({ exitCode: result.exitCode, document: jsonOrText(result.output) }).toMatchObject({
			exitCode: 1,
			document: {
				error: busyLineOf({
					name: basename(lot.lotFolder),
					pid: holder.pid ?? 0,
					started: holder.started ?? '',
				}),
				next: null,
			},
		})
	})

	it("a person's accept from main and lot status while another run holds the lot → both answer: the line is written, status exits 0", async () => {
		const lot = await redLot()
		const held = holdRunLock({ lockFolder: lot.lotFolder })
		await held.ready

		const accepted = await lotCommand({
			cwd: lot.start.repository,
			argv: [
				'accept',
				LOT_DOUBLE_CASE,
				LOT_ACCEPT_REASON,
				'--by',
				LOT_PERSON,
				'--lot',
				basename(lot.lotFolder),
			],
			now: TDD_NOW,
		})
		const status = await lotCommand({
			cwd: lot.worktree,
			argv: ['status', basename(lot.lotFolder)],
		})
		await held.release()

		const { accept = [] } = JSON.parse(readFileSync(join(lot.worktree, LOT_FILE), 'utf8')) as {
			accept?: { case: string }[]
		}
		expect({
			acceptedExit: accepted.exitCode,
			written: accept.map((entry) => entry.case),
			statusExit: status.exitCode,
		}).toEqual({ acceptedExit: 0, written: [LOT_DOUBLE_CASE], statusExit: 0 })
	})
})
