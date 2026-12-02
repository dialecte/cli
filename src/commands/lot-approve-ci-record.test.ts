/**
 * `dialecte lot approve` keeps what the host's checks said (CI evidence, design 2.2): its read of the checks is
 * appended to `ci.jsonl` before its approval line, and on a refusal too; a head still pending or failing is refused
 * as before; a refused host read writes nothing.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { REVIEW_CHANGE_REQUEST_NUMBER, REVIEWER } from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { CI_RECORD_FILE } from '../lib/landing/ci-record.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotApprove } from './lot-approve.ts'

import { describe, expect, it } from 'vitest'

import type { ChangeRequestChecks } from '../lib/host/host.types.ts'

const NOW = new Date('2026-11-27T10:00:00.000Z')
const RUN_URL = 'https://host.test/o/r/actions/runs/111'

/** The lines of a record file of the lot folder as objects; none without the file. */
function linesOf(params: { lotFolder: string; file: string }): unknown[] {
	const path = join(params.lotFolder, params.file)
	return existsSync(path)
		? readFileSync(path, 'utf8')
				.split('\n')
				.filter((line) => line !== '')
				.map((line) => JSON.parse(line) as unknown)
		: []
}

/** The checks of run `111` on `head`: `ci-ok` in the state asked for (`failing` and `pending` name it). */
function checksOf(params: {
	head: string
	state: 'green' | 'failing' | 'pending'
}): ChangeRequestChecks {
	const outcome = params.state === 'green' ? 'passed' : params.state
	return {
		head: params.head,
		state: params.state,
		failing: params.state === 'failing' ? ['ci-ok'] : [],
		pending: params.state === 'pending' ? ['ci-ok'] : [],
		checks: [{ name: 'ci-ok', outcome, run: '111', url: `${RUN_URL}/job/1` }],
	}
}

describe('dialecte lot approve: the CI record', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('green checks on the landed head → approved, the read in ci.jsonl as a line of approve, written before the approval line', () => {
		const lot = landedLot()
		const checks = checksOf({ head: lot.head, state: 'green' })
		const { host } = recordingHost({ existing: lot.changeRequest, checks })

		const result = runLotApprove({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--by', REVIEWER],
			host,
			now: NOW,
		})

		expect(result.exitCode).toBe(0)
		expect(linesOf({ lotFolder: lot.lotFolder, file: CI_RECORD_FILE })).toEqual([
			{
				schema: 1,
				at: NOW.toISOString(),
				by: 'approve',
				number: REVIEW_CHANGE_REQUEST_NUMBER,
				head: lot.head,
				state: 'green',
				checks: checks.checks,
			},
		])
		expect(linesOf({ lotFolder: lot.lotFolder, file: STORE_FILES.approvals })).toHaveLength(1)
		const read = statSync(join(lot.lotFolder, CI_RECORD_FILE), { bigint: true })
		const approval = statSync(join(lot.lotFolder, STORE_FILES.approvals), { bigint: true })
		expect(read.mtimeNs <= approval.mtimeNs).toBe(true)
	})

	it.each<{ state: 'pending' | 'failing'; reason: string }>([
		{ state: 'pending', reason: 'checks pending on the head: ci-ok' },
		{ state: 'failing', reason: 'checks failing on the head: ci-ok' },
	])(
		'$state checks on the landed head → refused, nothing approved or queued, the read still recorded',
		({ state, reason }) => {
			const lot = landedLot()
			const checks = checksOf({ head: lot.head, state })
			const { host, calls } = recordingHost({ existing: lot.changeRequest, checks })

			const result = runLotApprove({
				cwd: lot.workspace.repository,
				argv: [LOT_NAME, '--by', REVIEWER],
				host,
				now: NOW,
			})

			expect(result.exitCode).toBe(1)
			expect(result.output).toContain(reason)
			expect(calls).not.toContain(`queue ${REVIEW_CHANGE_REQUEST_NUMBER}`)
			expect(linesOf({ lotFolder: lot.lotFolder, file: STORE_FILES.approvals })).toEqual([])
			expect(linesOf({ lotFolder: lot.lotFolder, file: CI_RECORD_FILE })).toEqual([
				expect.objectContaining({ by: 'approve', head: lot.head, state, checks: checks.checks }),
			])
		},
	)

	it('the host refusing the checks read → refused, nothing recorded in ci.jsonl nor approved', () => {
		const lot = landedLot()
		const { host } = recordingHost({
			existing: lot.changeRequest,
			refusals: { readChecks: 'gh pr view: exit 1' },
		})

		const result = runLotApprove({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--by', REVIEWER],
			host,
			now: NOW,
		})

		expect(result.exitCode).toBe(1)
		expect(linesOf({ lotFolder: lot.lotFolder, file: CI_RECORD_FILE })).toEqual([])
		expect(linesOf({ lotFolder: lot.lotFolder, file: STORE_FILES.approvals })).toEqual([])
	})

	it('the queue refusing, then a second run → two reads recorded, one approval', () => {
		const lot = landedLot()
		const checks = checksOf({ head: lot.head, state: 'green' })
		const refusing = recordingHost({
			existing: lot.changeRequest,
			checks,
			queueRefusal: 'gh pr merge: HTTP 502',
		})
		runLotApprove({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--by', REVIEWER],
			host: refusing.host,
			now: NOW,
		})
		const queuing = recordingHost({
			existing: { ...lot.changeRequest, body: refusing.bodies.at(-1) ?? '' },
			checks,
		})

		runLotApprove({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--by', REVIEWER],
			host: queuing.host,
			now: new Date('2026-11-27T11:00:00.000Z'),
		})

		expect(linesOf({ lotFolder: lot.lotFolder, file: CI_RECORD_FILE })).toEqual([
			expect.objectContaining({ by: 'approve', at: NOW.toISOString() }),
			expect.objectContaining({ by: 'approve', at: '2026-11-27T11:00:00.000Z' }),
		])
		expect(linesOf({ lotFolder: lot.lotFolder, file: STORE_FILES.approvals })).toHaveLength(1)
	})
})
