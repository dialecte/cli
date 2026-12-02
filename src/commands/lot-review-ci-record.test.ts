/**
 * `dialecte lot review` keeps what the host's checks said (CI evidence, design 2.2): one `ci.jsonl` line per read of
 * the checks, pending, failing or green, and its `ci <state> on <head>` line; a refused host read writes nothing, an id
 * two stores hold neither (the lot is resolved in write mode).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { OTHER_HEAD, REVIEW_CHANGE_REQUEST_NUMBER } from '../../test/lot-review.constants.ts'
import { landedLot } from '../../test/lot-review.ts'
import { createWorkspaceWithLots, writeStoreListFile } from '../../test/lot-stores.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { CI_RECORD_FILE } from '../lib/landing/ci-record.constants.ts'
import { runLotReview } from './lot-review.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ChangeRequestChecks } from '../lib/host/host.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-11-27T10:00:00.000Z')
const RUN_URL = 'https://host.test/o/r/actions/runs/111'

/** The lines of the lot folder's `ci.jsonl` as objects; none without the file. */
function ciLinesOf(lotFolder: string): unknown[] {
	const file = join(lotFolder, CI_RECORD_FILE)
	return existsSync(file)
		? readFileSync(file, 'utf8')
				.split('\n')
				.filter((line) => line !== '')
				.map((line) => JSON.parse(line) as unknown)
		: []
}

/** The checks of one run (`111`) on `head`: the ones named, with the outcome each is given. */
function checksOf(params: {
	head: string
	state: ChangeRequestChecks['state']
	outcomes: Record<string, 'passed' | 'failing' | 'pending'>
}): ChangeRequestChecks {
	const checks = Object.entries(params.outcomes).map(([name, outcome]) => ({
		name,
		outcome,
		run: '111',
		url: `${RUN_URL}/job/${name}`,
	}))
	return {
		head: params.head,
		state: params.state,
		failing: checks.filter((check) => check.outcome === 'failing').map((check) => check.name),
		pending: checks.filter((check) => check.outcome === 'pending').map((check) => check.name),
		checks,
	}
}

describe('dialecte lot review: the CI record', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{
		name: string
		state: ChangeRequestChecks['state']
		outcomes: Record<string, 'passed' | 'failing' | 'pending'>
		line: (head: string) => string
	}>([
		{
			name: 'a pending read',
			state: 'pending',
			outcomes: { 'ci-ok': 'pending', build: 'passed' },
			line: (head) => `ci pending on ${head}: run 111 · 2 checks · pending ci-ok`,
		},
		{
			name: 'a failing read',
			state: 'failing',
			outcomes: { 'ci-ok': 'passed', 'shard 2': 'failing' },
			line: (head) => `ci failing on ${head}: run 111 · 2 checks · failing shard 2`,
		},
		{
			name: 'a failing read beside a pending check',
			state: 'failing',
			outcomes: { lint: 'failing', docs: 'failing', 'ci-ok': 'pending' },
			line: (head) =>
				`ci failing on ${head}: run 111 · 3 checks · failing lint, docs · pending ci-ok`,
		},
		{
			name: 'a green read',
			state: 'green',
			outcomes: { 'ci-ok': 'passed', build: 'passed' },
			line: (head) => `ci green on ${head}: run 111 · 2 checks`,
		},
	])(
		'$name → one ci.jsonl line with each check, and its ci line printed',
		({ state, outcomes, line }) => {
			const lot = landedLot()
			const checks = checksOf({ head: lot.head, state, outcomes })
			const { host } = recordingHost({ existing: lot.changeRequest, checks })

			const result = runLotReview({
				cwd: lot.workspace.repository,
				argv: [LOT_NAME, '--no-open'],
				host,
				now: NOW,
			})

			expect(result.exitCode).toBe(0)
			expect(result.output.split('\n')).toContain(line(lot.head.slice(0, 12)))
			expect(ciLinesOf(lot.lotFolder)).toEqual([
				{
					schema: 1,
					at: NOW.toISOString(),
					by: 'review',
					number: REVIEW_CHANGE_REQUEST_NUMBER,
					head: lot.head,
					state,
					checks: checks.checks,
				},
			])
		},
	)

	it('two reads → two lines, the first untouched (the record is the history)', () => {
		const lot = landedLot()
		const pending = checksOf({ head: lot.head, state: 'pending', outcomes: { 'ci-ok': 'pending' } })
		const green = checksOf({ head: lot.head, state: 'green', outcomes: { 'ci-ok': 'passed' } })

		runLotReview({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--no-open'],
			host: recordingHost({ existing: lot.changeRequest, checks: pending }).host,
			now: NOW,
		})
		const afterFirst = ciLinesOf(lot.lotFolder)
		runLotReview({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--no-open'],
			host: recordingHost({ existing: lot.changeRequest, checks: green }).host,
			now: new Date('2026-11-27T11:00:00.000Z'),
		})

		expect(afterFirst).toHaveLength(1)
		expect(ciLinesOf(lot.lotFolder)).toEqual([
			afterFirst[0],
			expect.objectContaining({ state: 'green', at: '2026-11-27T11:00:00.000Z' }),
		])
	})

	it('checks that ran on another head than the landed one → the line names the head they ran on', () => {
		const lot = landedLot()
		const checks = checksOf({ head: OTHER_HEAD, state: 'green', outcomes: { 'ci-ok': 'passed' } })
		const { host } = recordingHost({ existing: lot.changeRequest, checks })

		runLotReview({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--no-open'],
			host,
			now: NOW,
		})

		expect(ciLinesOf(lot.lotFolder)).toEqual([expect.objectContaining({ head: OTHER_HEAD })])
	})

	it.each<{ name: string; refusals: NonNullable<Parameters<typeof recordingHost>[0]> }>([
		{
			name: 'the host refusing the checks read',
			refusals: { refusals: { readChecks: 'gh pr view: exit 1' } },
		},
		{
			name: 'the host refusing the change request read',
			refusals: { refusals: { readChangeRequest: 'gh pr view: exit 1' } },
		},
	])('$name → nothing recorded', ({ refusals }) => {
		const lot = landedLot()
		const { host } = recordingHost({ existing: lot.changeRequest, ...refusals })

		runLotReview({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--no-open'],
			host,
			now: NOW,
		})

		expect(ciLinesOf(lot.lotFolder)).toEqual([])
	})

	it('an index two stores hold → refused naming both, nothing recorded in either, the host never asked', () => {
		const lot = landedLot()
		const other = createWorkspaceWithLots({ names: ['0001-repo-other'] })
		writeStoreListFile({ stores: [lot.workspace.store, other.workspace.store] })
		const { host, calls } = recordingHost({
			existing: lot.changeRequest,
			checks: checksOf({ head: lot.head, state: 'green', outcomes: { 'ci-ok': 'passed' } }),
		})

		const result = runLotReview({
			cwd: lot.workspace.repository,
			argv: ['0001', '--no-open'],
			host,
			now: NOW,
		})

		expect(result.exitCode).toBe(2)
		expect(result.output).toContain('0001 names several lots')
		expect(ciLinesOf(lot.lotFolder)).toEqual([])
		expect(ciLinesOf(other.folders['0001-repo-other'])).toEqual([])
		expect(calls).toEqual([])
	})
})
