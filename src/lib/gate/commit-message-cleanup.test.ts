/** git's cleanup default per message source: `messageSourceOf` and `cleanupModeOf`, pure functions of strings. */
import { cleanupModeOf, messageSourceOf } from './commit-message-cleanup.ts'

import { describe, expect, it } from 'vitest'

import type { CommitCleanup, MessageSource } from './hook-declared-commit.types.ts'

type SourceRow = {
	title: string
	gitEditor: string | undefined
	indexFile: string | undefined
	source: MessageSource
}

type CleanupRow = {
	title: string
	configured: string | undefined
	source: MessageSource
	expected: CommitCleanup
}

const INDEX = '/repo/.git/index'

describe('messageSourceOf', () => {
	it.each<SourceRow>([
		{
			title: 'GIT_EDITOR : with an index file -> no-editor',
			gitEditor: ':',
			indexFile: INDEX,
			source: 'no-editor',
		},
		{
			title: 'GIT_EDITOR : without an index file -> no-editor',
			gitEditor: ':',
			indexFile: undefined,
			source: 'no-editor',
		},
		{
			title: 'GIT_EDITOR vi with an index file -> editor',
			gitEditor: 'vi',
			indexFile: INDEX,
			source: 'editor',
		},
		{
			title: 'GIT_EDITOR vi without an index file -> editor',
			gitEditor: 'vi',
			indexFile: undefined,
			source: 'editor',
		},
		{
			title: 'GIT_EDITOR empty with an index file -> editor',
			gitEditor: '',
			indexFile: INDEX,
			source: 'editor',
		},
		{
			title: 'GIT_EDITOR empty without an index file -> editor',
			gitEditor: '',
			indexFile: undefined,
			source: 'editor',
		},
		{
			title: 'no GIT_EDITOR, an index file (git ran the hook) -> editor',
			gitEditor: undefined,
			indexFile: INDEX,
			source: 'editor',
		},
		{
			title: 'no GIT_EDITOR, no index file (a hand run) -> unknown',
			gitEditor: undefined,
			indexFile: undefined,
			source: 'unknown',
		},
	])('$title', ({ gitEditor, indexFile, source }) => {
		expect(messageSourceOf({ gitEditor, indexFile })).toBe(source)
	})
})

describe('cleanupModeOf', () => {
	it.each<CleanupRow>([
		{
			title: 'unset, editor -> strip, default',
			configured: undefined,
			source: 'editor',
			expected: { mode: 'strip', from: 'default', configured: undefined },
		},
		{
			title: 'unset, no-editor -> whitespace, default',
			configured: undefined,
			source: 'no-editor',
			expected: { mode: 'whitespace', from: 'default', configured: undefined },
		},
		{
			title: 'unset, unknown -> whitespace, default',
			configured: undefined,
			source: 'unknown',
			expected: { mode: 'whitespace', from: 'default', configured: undefined },
		},
		{
			title: 'default, editor -> strip, default',
			configured: 'default',
			source: 'editor',
			expected: { mode: 'strip', from: 'default', configured: 'default' },
		},
		{
			title: 'default, no-editor -> whitespace, default',
			configured: 'default',
			source: 'no-editor',
			expected: { mode: 'whitespace', from: 'default', configured: 'default' },
		},
		{
			title: 'default, unknown -> whitespace, default',
			configured: 'default',
			source: 'unknown',
			expected: { mode: 'whitespace', from: 'default', configured: 'default' },
		},
		{
			title: 'strip, editor -> strip, config',
			configured: 'strip',
			source: 'editor',
			expected: { mode: 'strip', from: 'config', configured: 'strip' },
		},
		{
			title: 'strip, no-editor -> strip, config',
			configured: 'strip',
			source: 'no-editor',
			expected: { mode: 'strip', from: 'config', configured: 'strip' },
		},
		{
			title: 'strip, unknown -> strip, config',
			configured: 'strip',
			source: 'unknown',
			expected: { mode: 'strip', from: 'config', configured: 'strip' },
		},
		{
			title: 'whitespace, editor -> whitespace, config',
			configured: 'whitespace',
			source: 'editor',
			expected: { mode: 'whitespace', from: 'config', configured: 'whitespace' },
		},
		{
			title: 'whitespace, no-editor -> whitespace, config',
			configured: 'whitespace',
			source: 'no-editor',
			expected: { mode: 'whitespace', from: 'config', configured: 'whitespace' },
		},
		{
			title: 'whitespace, unknown -> whitespace, config',
			configured: 'whitespace',
			source: 'unknown',
			expected: { mode: 'whitespace', from: 'config', configured: 'whitespace' },
		},
		{
			title: 'verbatim, editor -> verbatim, config',
			configured: 'verbatim',
			source: 'editor',
			expected: { mode: 'verbatim', from: 'config', configured: 'verbatim' },
		},
		{
			title: 'verbatim, no-editor -> verbatim, config',
			configured: 'verbatim',
			source: 'no-editor',
			expected: { mode: 'verbatim', from: 'config', configured: 'verbatim' },
		},
		{
			title: 'verbatim, unknown -> verbatim, config',
			configured: 'verbatim',
			source: 'unknown',
			expected: { mode: 'verbatim', from: 'config', configured: 'verbatim' },
		},
		{
			title: 'scissors, editor -> scissors, config',
			configured: 'scissors',
			source: 'editor',
			expected: { mode: 'scissors', from: 'config', configured: 'scissors' },
		},
		{
			title: 'scissors, no-editor -> whitespace, config-no-editor',
			configured: 'scissors',
			source: 'no-editor',
			expected: { mode: 'whitespace', from: 'config-no-editor', configured: 'scissors' },
		},
		{
			title: 'scissors, unknown -> whitespace, config-no-editor',
			configured: 'scissors',
			source: 'unknown',
			expected: { mode: 'whitespace', from: 'config-no-editor', configured: 'scissors' },
		},
		{
			title: 'Strip, editor -> whitespace, config-unknown',
			configured: 'Strip',
			source: 'editor',
			expected: { mode: 'whitespace', from: 'config-unknown', configured: 'Strip' },
		},
		{
			title: 'Strip, no-editor -> whitespace, config-unknown',
			configured: 'Strip',
			source: 'no-editor',
			expected: { mode: 'whitespace', from: 'config-unknown', configured: 'Strip' },
		},
		{
			title: 'Strip, unknown -> whitespace, config-unknown',
			configured: 'Strip',
			source: 'unknown',
			expected: { mode: 'whitespace', from: 'config-unknown', configured: 'Strip' },
		},
	])('$title', ({ configured, source, expected }) => {
		expect(cleanupModeOf({ configured, source })).toEqual(expected)
	})
})
