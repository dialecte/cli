/** The words of a reopen's lines: each filled template against the whole sentence, written out here. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	REOPEN_APPROVE_LINES,
	REOPEN_FIX_NEXT,
	REOPEN_LAND_LINES,
	REOPEN_LINES,
	REOPEN_STATUS_SUFFIX,
} from './reopen-lot.constants.ts'

import { describe, expect, it } from 'vitest'

describe('the words of a reopen', () => {
	it.each<[string, { template: string; values: Record<string, string>; sentence: string }]>([
		[
			'REOPEN_LAND_LINES.readyUnrecorded → pushed, the ready mark not recorded, land again',
			{
				template: REOPEN_LAND_LINES.readyUnrecorded,
				values: { lot: '0007-repo-y', head: '9f3c1a7b5e20' },
				sentence:
					'lot land: 0007-repo-y is pushed at 9f3c1a7b5e20, but its ready mark could not be recorded: dialecte lot land 0007-repo-y again records it',
			},
		],
		[
			'REOPEN_LINES.dequeued → the approved request taken out of the queue',
			{
				template: REOPEN_LINES.dequeued,
				values: { number: '41', head: '9f3c1a7b5e20' },
				sentence:
					'change request #41 was approved at 9f3c1a7b5e20: taken back out of the queue (a draft again) before the reopen',
			},
		],
		[
			"REOPEN_LINES.queueRefused → the host's reason, nothing written",
			{
				template: REOPEN_LINES.queueRefused,
				values: { number: '41', reason: 'denied' },
				sentence:
					'lot station: the host refused to take change request #41 out of the queue: denied: nothing written; run the start again',
			},
		],
		[
			'REOPEN_LINES.nothingToReopen → the state read named',
			{
				template: REOPEN_LINES.nothingToReopen,
				values: { lot: '0007-repo-y', state: 'input-required' },
				sentence:
					'lot station: 0007-repo-y is input-required: there is nothing to reopen (only a ready lot that landed through its change request reopens)',
			},
		],
		[
			'REOPEN_LINES.notReopening → the stations that reopen named',
			{
				template: REOPEN_LINES.notReopening,
				values: { station: 'fixer', stations: 'test-writer or implementer' },
				sentence:
					'lot station: fixer reopens no lot: --reopen is for a start of test-writer or implementer',
			},
		],
		[
			'REOPEN_LINES.deltaNoWorktree → the plain delta command of the round',
			{
				template: REOPEN_LINES.deltaNoWorktree,
				values: { lot: '0007-repo-y', round: '2' },
				sentence:
					'lot delta: round 2 is a reopen round: --worktree has no form for it; run dialecte lot delta 0007-repo-y --round 2',
			},
		],
		[
			"REOPEN_APPROVE_LINES.reopened → the reopen's reason, land first",
			{
				template: REOPEN_APPROVE_LINES.reopened,
				values: { lot: '0007-repo-y', reason: 'the CI run went red' },
				sentence:
					'lot approve: 0007-repo-y is reopened (the CI run went red): dialecte lot land 0007-repo-y lands it again first',
			},
		],
		[
			'REOPEN_APPROVE_LINES.noReview → the status command and the reopen round',
			{
				template: REOPEN_APPROVE_LINES.noReview,
				values: { lot: '0007-repo-y', round: '2' },
				sentence:
					'lot approve: 0007-repo-y was reopened and no approving review round covers it: dialecte lot status 0007-repo-y names the step; the reopen round is 2',
			},
		],
		[
			'REOPEN_APPROVE_LINES.treeMoved → the verify route, else the next round',
			{
				template: REOPEN_APPROVE_LINES.treeMoved,
				values: { lot: '0007-repo-y', round: '2', next: '3' },
				sentence:
					'lot approve: the head\'s tree is not the one reviewed in round 2 (a rebase onto a moved base is the usual cause): dialecte lot verify 0007-repo-y --by <who> --note "<why>" records that a person checked it, or the next round: dialecte lot snapshot 0007-repo-y --round 3 --beyond-cap --by <who> --reason <text>',
			},
		],
		[
			"REOPEN_STATUS_SUFFIX → the reopen's reason",
			{
				template: REOPEN_STATUS_SUFFIX,
				values: { reason: 'the CI run went red' },
				sentence: ' (reopened: the CI run went red)',
			},
		],
		[
			'REOPEN_FIX_NEXT → the failing checks and the reopening start',
			{
				template: REOPEN_FIX_NEXT,
				values: { failing: 'lint, test (windows)', name: '0007-repo-y' },
				sentence:
					'fix lint, test (windows) in a reopened station: dialecte lot station 0007-repo-y start test-writer --step <n> --reopen "<why>" (implementer for a production-only fix), then follow lot status; reproduce it by hand with dialecte gate --fast or vitest on the failing files',
			},
		],
	])('%s', (_name, { template, values, sentence }) => {
		expect(fillMessage({ template, values })).toBe(sentence)
	})
})
