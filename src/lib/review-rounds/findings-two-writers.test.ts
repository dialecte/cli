/**
 * The review records of a lot are changed under the lot's record lock: a second writer's change, made while the lock
 * is held, is read by the verb that waited for it and kept. The holder is a real second process that takes
 * `<lot folder>/record.lock`, writes its own change the way a locked writer does, and frees the lock.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { landingLotOf } from '../../../test/landing-lot.ts'
import { initializeRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import {
	HOLD_SCRIPT,
	PID_LOCK_MODULE,
	RELEASE_SCRIPT,
	RELEASED_AT_FILE,
} from '../../../test/two-writers.constants.ts'
import { startHeldChild } from '../../../test/two-writers.ts'
import { runRecordVerb } from '../../commands/record.ts'
import { RECORD_LOCK_FILE } from '../store/update-record.constants.ts'
import { appendDecision } from './decisions-file.ts'
import { readDecisions } from './decisions-table.ts'
import { appendFinding } from './findings-ledger.ts'
import {
	DECISION_AUTHOR,
	DECISION_REASON,
	DECISIONS_HEAD,
	FINDING_ARGUMENTS,
	HELD_DECISION_ROW,
	HELD_FINDING,
	LEDGER_HEAD,
	OWN_DECISION,
	OWN_FINDING,
	REVIEW_HOLD_MS,
} from './findings-two-writers.constants.ts'
import { readReviewRecord, writeReviewRecord } from './review-record.ts'
import { DECISIONS_FILE, LEDGER_FILE } from './review-rounds.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A child that holds the lot's record lock, then writes `written` as `file` and frees it. */
function holder(params: { lot: LandingLot; file: string; written: string }) {
	return startHeldChild({
		folder: temporaryFolder('review-two-writers-'),
		hold: HOLD_SCRIPT,
		release: RELEASE_SCRIPT,
		holdMs: REVIEW_HOLD_MS,
		args: [
			PID_LOCK_MODULE,
			join(params.lot.lotFolder, RECORD_LOCK_FILE),
			params.file,
			params.written,
		],
	})
}

/** The ledger row of a finding of round 1, in the state given. */
export function ledgerRowOf(params: { id: string; text: string; state: string }): string {
	return `| ${params.id} | 1 | blocking | a.ts:1 | ${params.text} | ${params.state} |\n`
}

function ledgerIds(ledger: string): string[] {
	return [...readFileSync(ledger, 'utf8').matchAll(/^\| (R\d+-\d+) \|/gm)].map((match) => match[1])
}

describe('the review records under the record lock', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('two findings from two processes (appendFinding) -> two rows with two ids', async () => {
		const lot = landingLotOf()
		const ledger = join(lot.lotFolder, LEDGER_FILE)
		const held = holder({
			lot,
			file: ledger,
			written: `${LEDGER_HEAD}${ledgerRowOf({ id: 'R1-1', text: HELD_FINDING, state: 'open' })}`,
		})
		await held.ready

		const id = appendFinding({
			path: ledger,
			title: 'lot',
			round: 1,
			severity: 'blocking',
			at: 'a.ts:1',
			finding: OWN_FINDING,
		})
		await held.exited

		const text = readFileSync(ledger, 'utf8')
		expect({
			id,
			ids: ledgerIds(ledger),
			both: [HELD_FINDING, OWN_FINDING].map((finding) => text.includes(finding)),
		}).toEqual({ id: 'R1-2', ids: ['R1-1', 'R1-2'], both: [true, true] })
	})

	it("a decision (recordDecision) -> changes its state cell under the record lock: another row's change made meanwhile survives", async () => {
		const lot = landingLotOf()
		const ledger = join(lot.lotFolder, LEDGER_FILE)
		const first = ledgerRowOf({ id: 'R1-1', text: OWN_FINDING, state: 'open' })
		writeFileSync(
			ledger,
			`${LEDGER_HEAD}${first}${ledgerRowOf({ id: 'R1-2', text: HELD_FINDING, state: 'open' })}`,
		)
		const held = holder({
			lot,
			file: ledger,
			written: `${LEDGER_HEAD}${first}${ledgerRowOf({ id: 'R1-2', text: HELD_FINDING, state: 'logged (held)' })}`,
		})
		await held.ready

		const result = runRecordVerb({
			verb: 'decide',
			cwd: lot.worktree,
			argv: [lot.lotFolder, 'R1-1', 'accepted', DECISION_REASON],
		})
		await held.exited

		expect({ exit: result.exitCode, ledger: readFileSync(ledger, 'utf8') }).toEqual({
			exit: 0,
			ledger: `${LEDGER_HEAD}${ledgerRowOf({ id: 'R1-1', text: OWN_FINDING, state: `accepted (${DECISION_REASON})` })}${ledgerRowOf({ id: 'R1-2', text: HELD_FINDING, state: 'logged (held)' })}`,
		})
	})

	it('a decision block (appendDecision) -> is appended under the record lock: the row a holder wrote meanwhile stays', async () => {
		const lot = landingLotOf()
		const decisions = join(lot.lotFolder, DECISIONS_FILE)
		const held = holder({ lot, file: decisions, written: `${DECISIONS_HEAD}${HELD_DECISION_ROW}` })
		await held.ready

		appendDecision({
			path: decisions,
			title: 'lot',
			decision: OWN_DECISION,
			by: DECISION_AUTHOR,
			when: '2026-11-08',
		})
		await held.exited

		expect(readDecisions(decisions).map((row) => row.decision)).toEqual([
			'held decision',
			OWN_DECISION,
		])
	})

	it('the review record (writeReviewRecord) -> is derived from the files as they are under the lock: a finding a holder wrote meanwhile is in it', async () => {
		const lot = landingLotOf()
		const ledger = join(lot.lotFolder, LEDGER_FILE)
		const first = ledgerRowOf({ id: 'R1-1', text: OWN_FINDING, state: 'open' })
		writeFileSync(ledger, `${LEDGER_HEAD}${first}`)
		const held = holder({
			lot,
			file: ledger,
			written: `${LEDGER_HEAD}${first}${ledgerRowOf({ id: 'R1-2', text: HELD_FINDING, state: 'open' })}`,
		})
		await held.ready

		writeReviewRecord({ folder: lot.lotFolder })
		await held.exited

		expect({
			derived: existsSync(join(lot.lotFolder, 'review.jsonl')),
			ids: readReviewRecord({ folder: lot.lotFolder })?.findings.map((finding) => finding.id),
		}).toEqual({ derived: true, ids: ['R1-1', 'R1-2'] })
	})

	it('two findings written by two processes to a plain hand-over folder of no lot (outside git) -> both survive, with two ids, the lock file in that folder', async () => {
		vi.stubEnv('XDG_STATE_HOME', temporaryFolder('review-state-'))
		const folder = join(realpathSync(temporaryFolder('review-plain-folder-')), 'handover')
		mkdirSync(folder)
		const checkout = initializeRepository({ root: temporaryFolder('review-no-lot-checkout-') })
		const ledger = join(folder, LEDGER_FILE)
		const childFolder = temporaryFolder('review-plain-child-')
		const held = startHeldChild({
			folder: childFolder,
			hold: HOLD_SCRIPT,
			release: RELEASE_SCRIPT,
			holdMs: REVIEW_HOLD_MS,
			args: [
				PID_LOCK_MODULE,
				join(folder, RECORD_LOCK_FILE),
				ledger,
				`${LEDGER_HEAD}${ledgerRowOf({ id: 'R1-1', text: HELD_FINDING, state: 'open' })}`,
			],
		})
		await held.ready

		const result = runRecordVerb({
			verb: 'finding',
			cwd: checkout,
			argv: [folder, OWN_FINDING, ...FINDING_ARGUMENTS],
		})
		const returnedAt = Date.now()
		await held.exited

		const text = readFileSync(ledger, 'utf8')
		expect({
			exit: result.exitCode,
			ids: ledgerIds(ledger),
			both: [HELD_FINDING, OWN_FINDING].map((finding) => text.includes(finding)),
			waited: returnedAt >= Number(readFileSync(join(childFolder, RELEASED_AT_FILE), 'utf8')),
		}).toEqual({
			exit: 0,
			ids: ['R1-1', 'R1-2'],
			both: [true, true],
			waited: true,
		})
	})
})
