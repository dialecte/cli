/**
 * The listing verbs hold the lot's run lock: an agent accept and a case-form move started while another run holds the
 * lot are refused at start, before any listing or write; one that starts holds the lock until its write, seen from a
 * second process that holds the record lock and reads `run.lock` while the verb waits. A person's accept takes only
 * the record lock, so it is written while an agent accept holds the run lock.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	LOT_ACCEPT_REASON,
	LOT_DONE,
	LOT_DOUBLE_CALL,
	LOT_DOUBLE_CASE,
	LOT_FILE_TEST,
	LOT_NEGATIVE_CALL,
	LOT_NEGATIVE_CASE,
	LOT_PERSON,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { addTestOf } from '../../test/accept-standing-lot.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { armListingMarker, markerWritten } from '../../test/listing-marker.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { A4B_LABEL, A4_LABEL } from '../../test/retire-lot.constants.ts'
import { strandedLotOf } from '../../test/retire-lot.ts'
import { observeRunLockAtWrite } from '../../test/run-lock-observer.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { RUN_LOCK_FILE } from '../../test/two-writers.constants.ts'
import { busyLineOf, holdRunLock } from '../../test/two-writers.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

const MOVE_REASON = 'the case was renamed'

/** A real lot whose base holds the sum; its worktree adds two cases that pass on the base, and its `tdd red` ran. */
async function acceptableLot(): Promise<RebuiltLot> {
	const lot = await rebuiltLot({
		committed: {
			[LOT_PRODUCTION]: LOT_DONE,
			[LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]),
		},
		source: { canned: true },
		rebuilt: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, LOT_DOUBLE_CALL, LOT_NEGATIVE_CALL]) },
		from: false,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	return lot
}

/** The text of `path`, or null when it is absent. */
function textOf(path: string): string | null {
	return existsSync(path) ? readFileSync(path, 'utf8') : null
}

/** The cases `lot.json` accepts, in order. */
function acceptedCasesOf(lot: RebuiltLot): string[] {
	const text = textOf(join(lot.worktree, LOT_FILE))
	if (text === null) return []
	const { accept = [] } = JSON.parse(text) as { accept?: { case: string }[] }
	return accept.map((entry) => entry.case)
}

describe('the listing verbs under the run lock', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('an agent accept started while another run holds the lot (writeAccept) → exit 1 with the busy line, lot.json and the accept store untouched', async () => {
		const lot = await acceptableLot()
		const before = [
			textOf(join(lot.worktree, LOT_FILE)),
			textOf(join(lot.lotFolder, 'accepts.jsonl')),
		]
		const held = holdRunLock({ lockFolder: lot.lotFolder })
		await held.ready
		const holder = held.holder()
		const marker = armListingMarker({ worktree: lot.worktree })

		const result = await lotCommand({
			cwd: lot.worktree,
			argv: ['accept', LOT_DOUBLE_CASE, LOT_ACCEPT_REASON],
		})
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
			listed: markerWritten(marker),
			after: [textOf(join(lot.worktree, LOT_FILE)), textOf(join(lot.lotFolder, 'accepts.jsonl'))],
		}).toEqual({ exitCode: 1, busy: true, listed: false, after: before })
	})

	it('an agent accept that starts → holds the run lock until its write: run.lock names this process while the write waits, and is gone after', async () => {
		const lot = await acceptableLot()
		const observer = observeRunLockAtWrite({ lotFolder: lot.lotFolder })
		await observer.ready

		const result = await lotCommand({
			cwd: lot.worktree,
			argv: ['accept', LOT_DOUBLE_CASE, LOT_ACCEPT_REASON],
		})
		await observer.exited

		expect({
			exitCode: result.exitCode,
			heldWhileWaiting: observer.observedPid(),
			lockAfter: existsSync(join(lot.lotFolder, RUN_LOCK_FILE)),
		}).toEqual({ exitCode: 0, heldWhileWaiting: String(process.pid), lockAfter: false })
	})

	it("a person's accept from main while an agent accept holds the run lock → takes only the record lock: both lines are written", async () => {
		const lot = await acceptableLot()

		const agent = lotCommand({
			cwd: lot.worktree,
			argv: ['accept', LOT_DOUBLE_CASE, LOT_ACCEPT_REASON],
		})
		const person = lotCommand({
			cwd: lot.start.repository,
			argv: [
				'accept',
				LOT_NEGATIVE_CASE,
				LOT_ACCEPT_REASON,
				'--by',
				LOT_PERSON,
				'--lot',
				basename(lot.lotFolder),
			],
		})
		const results = await Promise.all([agent, person])

		expect({
			exits: results.map((result) => result.exitCode),
			cases: acceptedCasesOf(lot).sort(),
		}).toEqual({ exits: [0, 0], cases: [LOT_DOUBLE_CASE, LOT_NEGATIVE_CASE].sort() })
	})

	it('a case-form move started while another run holds the lot (writeCaseMove) → exit 1 with the busy line, lot.json untouched', async () => {
		const stranded = await strandedLotOf({ accepted: false })
		const { worktree, lotFolder } = stranded.lot
		const before = textOf(join(worktree, LOT_FILE))
		const held = holdRunLock({ lockFolder: lotFolder })
		await held.ready
		const holder = held.holder()
		const marker = armListingMarker({ worktree })

		const result = await lotCommand({
			cwd: worktree,
			argv: ['moved', A4_LABEL, A4B_LABEL, MOVE_REASON],
		})
		await held.release()

		expect({
			exitCode: result.exitCode,
			busy: result.output.includes(
				busyLineOf({ name: stranded.name, pid: holder.pid ?? 0, started: holder.started ?? '' }),
			),
			listed: markerWritten(marker),
			lotFile: textOf(join(worktree, LOT_FILE)),
		}).toEqual({ exitCode: 1, busy: true, listed: false, lotFile: before })
	})

	it('a case-form move that starts → holds the run lock until its write: run.lock names this process while the write waits, and is gone after', async () => {
		const stranded = await strandedLotOf({ accepted: false })
		const { worktree, lotFolder } = stranded.lot
		const observer = observeRunLockAtWrite({ lotFolder })
		await observer.ready

		const result = await lotCommand({
			cwd: worktree,
			argv: ['moved', A4_LABEL, A4B_LABEL, MOVE_REASON],
		})
		await observer.exited

		expect({
			exitCode: result.exitCode,
			heldWhileWaiting: observer.observedPid(),
			lockAfter: existsSync(join(lotFolder, RUN_LOCK_FILE)),
		}).toEqual({ exitCode: 0, heldWhileWaiting: String(process.pid), lockAfter: false })
	})
})
