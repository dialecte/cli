/** The words of the throwaway proof's keeps: a filled template against the whole sentence, written out here. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { BRANCH_GONE_TEXTS } from './throwaway-proof.constants.ts'

import { describe, expect, it } from 'vitest'

describe('the words of a branch that could not be read', () => {
	it.each<[string, { template: string; values: Record<string, string>; sentence: string }]>([
		[
			'BRANCH_GONE_TEXTS.unread → the worktree and the reason named, the worktree kept',
			{
				template: BRANCH_GONE_TEXTS.unread,
				values: { worktree: '/work/x', reason: 'git symbolic-ref --quiet HEAD in /work/x' },
				sentence:
					'the branch of /work/x could not be read (git symbolic-ref --quiet HEAD in /work/x); the cli keeps it',
			},
		],
	])('%s', (_name, { template, values, sentence }) => {
		expect(fillMessage({ template, values })).toBe(sentence)
	})
})
