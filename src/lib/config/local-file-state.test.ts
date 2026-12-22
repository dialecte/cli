/** What git says of the repository's `.dialecterc.local`: in its index, ignored, neither, or not judged. */
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { git, temporaryFolder } from '../../../test/scratch-repository.ts'
import { commonGitFolderOf } from '../git.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import { localFileStateOf } from './local-file-state.ts'

import { describe, expect, it } from 'vitest'

import type { SettingsWorkspace } from './__tests__/settings-workspace.types.ts'
import type { LocalFileState } from './config.types.ts'

const LOCAL = 'editor: zed\n'

/** A repository that ignores nothing: each case writes its own rule or commit. */
function openWorkspace(params: { local?: string } = {}): SettingsWorkspace {
	return createSettingsWorkspace({ ignored: false, ...params })
}

function stateOf(workspace: SettingsWorkspace): LocalFileState {
	return localFileStateOf({ localFile: workspace.localFile })
}

/** A repository whose core.excludesFile names a folder. */
function excludesFolderWorkspace(): SettingsWorkspace {
	const workspace = openWorkspace({ local: LOCAL })
	git({
		root: workspace.root,
		args: ['config', '--local', 'core.excludesFile', temporaryFolder('dialecte-excludes-')],
	})
	return workspace
}

function commitLocal(workspace: SettingsWorkspace): void {
	git({ root: workspace.root, args: ['add', '-f', '--', '.dialecterc.local'] })
	git({ root: workspace.root, args: ['commit', '-q', '-m', 'the local file'] })
}

describe('localFileStateOf', () => {
	it.each([
		{
			title: 'ignored by .gitignore',
			build(): SettingsWorkspace {
				const workspace = openWorkspace({ local: LOCAL })
				writeFileSync(join(workspace.root, '.gitignore'), '/.dialecterc.local*\n')
				return workspace
			},
		},
		{
			title: 'ignored by .git/info/exclude',
			build(): SettingsWorkspace {
				const workspace = openWorkspace({ local: LOCAL })
				const info = join(commonGitFolderOf(workspace.root), 'info')
				mkdirSync(info, { recursive: true })
				appendFileSync(join(info, 'exclude'), '/.dialecterc.local*\n')
				return workspace
			},
		},
	])('L1 $title, file present -> ignored', ({ build }) => {
		expect(stateOf(build())).toEqual({ state: 'ignored' })
	})

	it.each([
		{
			title: 'file present',
			build(): SettingsWorkspace {
				return openWorkspace({ local: LOCAL })
			},
		},
		{
			title: 'file absent',
			build(): SettingsWorkspace {
				return openWorkspace()
			},
		},
	])('L2 not ignored, $title -> exposed', ({ build }) => {
		expect(stateOf(build())).toEqual({ state: 'exposed' })
	})

	it.each([
		{
			title: 'committed',
			build(workspace: SettingsWorkspace): void {
				commitLocal(workspace)
			},
		},
		{
			title: 'staged only',
			build(workspace: SettingsWorkspace): void {
				git({ root: workspace.root, args: ['add', '-f', '--', '.dialecterc.local'] })
			},
		},
		{
			title: 'committed then deleted in the tree',
			build(workspace: SettingsWorkspace): void {
				commitLocal(workspace)
				rmSync(workspace.localFile)
			},
		},
		{
			title: 'tracked and matching an ignore rule',
			build(workspace: SettingsWorkspace): void {
				commitLocal(workspace)
				writeFileSync(join(workspace.root, '.gitignore'), '/.dialecterc.local*\n')
			},
		},
	])('L3 $title -> tracked', ({ build }) => {
		const workspace = openWorkspace({ local: LOCAL })
		build(workspace)
		expect(stateOf(workspace)).toEqual({ state: 'tracked' })
	})

	it('L4 committed, then git rm --cached, file kept in the tree and no rule -> exposed', () => {
		const workspace = openWorkspace({ local: LOCAL })
		commitLocal(workspace)
		git({ root: workspace.root, args: ['rm', '-q', '--cached', '--', '.dialecterc.local'] })
		expect(stateOf(workspace)).toEqual({ state: 'exposed' })
	})

	it.each([
		{
			title: 'a folder outside any repository',
			reason: /^fatal: not a git repository/,
			localFileOf(): string {
				return join(temporaryFolder('dialecte-no-repository-'), '.dialecterc.local')
			},
		},
		{
			title: 'a repository whose index is garbage',
			reason: /^fatal: .*index file smaller than expected/,
			localFileOf(): string {
				const workspace = openWorkspace({ local: LOCAL })
				writeFileSync(join(commonGitFolderOf(workspace.root), 'index'), 'not an index')
				return workspace.localFile
			},
		},
	])('L5 $title -> unreadable with a reason', ({ localFileOf, reason }) => {
		expect(localFileStateOf({ localFile: localFileOf() })).toEqual({
			state: 'unreadable',
			reason: expect.stringMatching(reason),
		})
	})

	/**
	 * Git for Windows reads a folder named by core.excludesFile as an empty list: `check-ignore` then exits 1 and the
	 * answer is `exposed` (fail closed), where other systems answer `unreadable` with git's reason.
	 */
	it("L5 'a repository whose core.excludesFile …' -> unreadable with a reason", () => {
		const workspace = excludesFolderWorkspace()
		if (process.platform === 'win32') {
			expect(stateOf(workspace)).toEqual({ state: 'exposed' })
			return
		}
		expect(stateOf(workspace)).toEqual({
			state: 'unreadable',
			reason: expect.stringMatching(/^fatal: cannot use .* as an exclude file$/),
		})
	})

	it('L6 a committed file named .Dialecterc.local -> tracked', () => {
		const workspace = openWorkspace()
		writeFileSync(join(workspace.root, '.Dialecterc.local'), LOCAL)
		git({ root: workspace.root, args: ['add', '-f', '--', '.Dialecterc.local'] })
		git({ root: workspace.root, args: ['commit', '-q', '-m', 'the local file, another case'] })
		expect(stateOf(workspace)).toEqual({ state: 'tracked' })
	})
})
