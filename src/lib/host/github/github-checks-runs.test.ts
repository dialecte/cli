/**
 * What the checks of a pull request carry (CI evidence, design 2.1): each check with its name, how it ended, the run
 * it belongs to (the `/actions/runs/<id>` segment of its page) and its page; a commit status by its target; the
 * newest run of each check in the order first met; `failing` and `pending` derived from them.
 */
import { checksOf } from './github-reads.ts'

import { describe, expect, it } from 'vitest'

import type { ChangeRequestChecks } from '../host.types.ts'

const RUN_URL = 'https://host.test/o/r/actions/runs'

/** `gh pr view --json headRefOid,statusCheckRollup` as gh writes it for these rollup entries. */
function rollupOf(entries: object[]): string {
	return JSON.stringify({ headRefOid: 'abc', statusCheckRollup: entries })
}

describe('checksOf: each check of the rollup', () => {
	it.each<{ name: string; entries: object[]; expected: ChangeRequestChecks }>([
		{
			name: 'check runs of one run → each with its outcome, the run id of its page and the page',
			entries: [
				{
					__typename: 'CheckRun',
					name: 'ci-ok',
					workflowName: 'ci',
					status: 'COMPLETED',
					conclusion: 'SUCCESS',
					detailsUrl: `${RUN_URL}/111/job/1`,
				},
				{
					__typename: 'CheckRun',
					name: 'shard 2',
					workflowName: 'ci',
					status: 'COMPLETED',
					conclusion: 'FAILURE',
					detailsUrl: `${RUN_URL}/111/job/2`,
				},
				{
					__typename: 'CheckRun',
					name: 'docs',
					workflowName: 'ci',
					status: 'IN_PROGRESS',
					conclusion: '',
					detailsUrl: `${RUN_URL}/111/job/3`,
				},
			],
			expected: {
				head: 'abc',
				state: 'failing',
				failing: ['shard 2'],
				pending: ['docs'],
				checks: [
					{ name: 'ci-ok', outcome: 'passed', run: '111', url: `${RUN_URL}/111/job/1` },
					{ name: 'shard 2', outcome: 'failing', run: '111', url: `${RUN_URL}/111/job/2` },
					{ name: 'docs', outcome: 'pending', run: '111', url: `${RUN_URL}/111/job/3` },
				],
			},
		},
		{
			name: 'a commit status → its context as the name, its target as the page, no run',
			entries: [
				{
					__typename: 'StatusContext',
					context: 'legacy',
					state: 'SUCCESS',
					targetUrl: 'https://status.test/builds/9',
				},
				{
					__typename: 'StatusContext',
					context: 'old',
					state: 'FAILURE',
					targetUrl: 'https://status.test/builds/10',
				},
			],
			expected: {
				head: 'abc',
				state: 'failing',
				failing: ['old'],
				pending: [],
				checks: [
					{ name: 'legacy', outcome: 'passed', url: 'https://status.test/builds/9' },
					{ name: 'old', outcome: 'failing', url: 'https://status.test/builds/10' },
				],
			},
		},
		{
			name: 'a check run with a page that names no run → its page and no run',
			entries: [
				{
					__typename: 'CheckRun',
					name: 'external',
					workflowName: '',
					status: 'COMPLETED',
					conclusion: 'SUCCESS',
					detailsUrl: 'https://external.test/report/5',
				},
			],
			expected: {
				head: 'abc',
				state: 'green',
				failing: [],
				pending: [],
				checks: [{ name: 'external', outcome: 'passed', url: 'https://external.test/report/5' }],
			},
		},
		{
			name: 'a check run again → only its newest run kept, its run id and page those of the newest, at its first place',
			entries: [
				{
					__typename: 'CheckRun',
					name: 'shard 2',
					workflowName: 'ci',
					status: 'COMPLETED',
					conclusion: 'FAILURE',
					startedAt: '2026-11-17T10:00:00Z',
					detailsUrl: `${RUN_URL}/200/job/1`,
				},
				{
					__typename: 'CheckRun',
					name: 'ci-ok',
					workflowName: 'ci',
					status: 'COMPLETED',
					conclusion: 'SUCCESS',
					startedAt: '2026-11-17T10:05:00Z',
					detailsUrl: `${RUN_URL}/200/job/2`,
				},
				{
					__typename: 'CheckRun',
					name: 'shard 2',
					workflowName: 'ci',
					status: 'COMPLETED',
					conclusion: 'SUCCESS',
					startedAt: '2026-11-17T10:30:00Z',
					detailsUrl: `${RUN_URL}/300/job/1`,
				},
			],
			expected: {
				head: 'abc',
				state: 'green',
				failing: [],
				pending: [],
				checks: [
					{ name: 'shard 2', outcome: 'passed', run: '300', url: `${RUN_URL}/300/job/1` },
					{ name: 'ci-ok', outcome: 'passed', run: '200', url: `${RUN_URL}/200/job/2` },
				],
			},
		},
		{
			name: 'no check on the head → no check',
			entries: [],
			expected: { head: 'abc', state: 'none', failing: [], pending: [], checks: [] },
		},
	])('$name', ({ entries, expected }) => {
		expect(checksOf({ text: rollupOf(entries) })).toEqual(expected)
	})
})
