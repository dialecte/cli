/**
 * A headline holding a word of a private list is refused as the public text it is, the word masked, before the
 * title is judged against the version the lot sets.
 */
import { changeRequestLot } from '../../../test/lot-describe.ts'
import { git } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { prepareChangeRequest } from './change-request-sources.ts'

import { describe, expect, it } from 'vitest'

describe('the title of a lot that sets a version', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a headline holding a private word and not naming the version → the public refusal, the word masked', () => {
		const lot = changeRequestLot({
			mainFiles: { 'package.json': '{ "version": "1.0.0" }\n' },
			lotFiles: {
				'changes/x.md': '### Added\n\n- `x` answers one.\n',
				'package.json': '{ "version": "1.1.0" }\n',
			},
			brief: {
				lots: [{ paths: ['src/', 'changes/'], message: 'feat(x): qzalpha12 answers one' }],
			},
		})
		git({
			root: lot.workspace.repository,
			args: ['config', 'dialecte.forbiddenWords', 'qzalpha12'],
		})

		const prepared = prepareChangeRequest({
			lotFolder: lot.lotFolder,
			worktree: lot.worktree,
			baseRef: 'main',
		})

		expect(prepared).toEqual({
			refusal:
				'the change request text holds a forbidden word `(private)` in brief.json lots[0].message: rewrite that record, nothing sent',
		})
		expect(JSON.stringify(prepared)).not.toContain('qzalpha12')
	})
})
