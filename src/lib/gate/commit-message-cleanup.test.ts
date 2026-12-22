/** git's cleanup default per message source: `messageSourceOf` and `cleanupModeOf`, pure functions of strings. */
import { cleanupModeOf, messageSourceOf } from './commit-message-cleanup.ts'

import { describe, expect, it } from 'vitest'

import type { MessageSource } from './hook-declared-commit.types.ts'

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
	mode: string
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
		{ title: 'unset, editor -> strip', configured: undefined, source: 'editor', mode: 'strip' },
		{
			title: 'unset, no-editor -> whitespace',
			configured: undefined,
			source: 'no-editor',
			mode: 'whitespace',
		},
		{
			title: 'unset, unknown -> whitespace',
			configured: undefined,
			source: 'unknown',
			mode: 'whitespace',
		},
		{ title: 'default, editor -> strip', configured: 'default', source: 'editor', mode: 'strip' },
		{
			title: 'default, no-editor -> whitespace',
			configured: 'default',
			source: 'no-editor',
			mode: 'whitespace',
		},
		{
			title: 'default, unknown -> whitespace',
			configured: 'default',
			source: 'unknown',
			mode: 'whitespace',
		},
		{ title: 'strip, editor -> strip', configured: 'strip', source: 'editor', mode: 'strip' },
		{ title: 'strip, no-editor -> strip', configured: 'strip', source: 'no-editor', mode: 'strip' },
		{ title: 'strip, unknown -> strip', configured: 'strip', source: 'unknown', mode: 'strip' },
		{
			title: 'whitespace, editor -> whitespace',
			configured: 'whitespace',
			source: 'editor',
			mode: 'whitespace',
		},
		{
			title: 'whitespace, no-editor -> whitespace',
			configured: 'whitespace',
			source: 'no-editor',
			mode: 'whitespace',
		},
		{
			title: 'whitespace, unknown -> whitespace',
			configured: 'whitespace',
			source: 'unknown',
			mode: 'whitespace',
		},
		{
			title: 'scissors, editor -> scissors',
			configured: 'scissors',
			source: 'editor',
			mode: 'scissors',
		},
		{
			title: 'scissors, no-editor -> scissors',
			configured: 'scissors',
			source: 'no-editor',
			mode: 'scissors',
		},
		{
			title: 'scissors, unknown -> scissors',
			configured: 'scissors',
			source: 'unknown',
			mode: 'scissors',
		},
		{
			title: 'verbatim, editor -> verbatim',
			configured: 'verbatim',
			source: 'editor',
			mode: 'verbatim',
		},
		{
			title: 'verbatim, no-editor -> verbatim',
			configured: 'verbatim',
			source: 'no-editor',
			mode: 'verbatim',
		},
		{
			title: 'verbatim, unknown -> verbatim',
			configured: 'verbatim',
			source: 'unknown',
			mode: 'verbatim',
		},
	])('$title', ({ configured, source, mode }) => {
		expect(cleanupModeOf({ configured, source })).toBe(mode)
	})
})

describe('cleanupModeOf - a configured value git does not know', () => {
	it('Strip (not matched exactly), editor -> whitespace: nothing strips', () => {
		expect(cleanupModeOf({ configured: 'Strip', source: 'editor' })).toBe('whitespace')
	})
})
