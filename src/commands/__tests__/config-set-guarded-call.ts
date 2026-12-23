/** The helpers of the guarded `config set` tests: what a repository holds before and after, the file `set` prints. */
import {
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	readlinkSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { git, temporaryFolder } from '../../../test/scratch-repository.ts'
import { createSettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.ts'
import { trackLocalFile } from '../../lib/config/__tests__/tracked-local-file.ts'
import { commonGitFolderOf } from '../../lib/git.ts'
import { LOCAL_FILE_NAME } from './config-set-call.constants.ts'
import { otherFilesOf, realPathOf, textOrAbsent } from './config-set-call.ts'
import { LOCAL_TEXT } from './config-set-guarded.constants.ts'

import type { SettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.types.ts'
import type { PathSnapshot, RepositorySnapshot } from './config-set-guarded.types.ts'

/** The local file of `workspace` as `set` prints it: the checkout's real top, whatever the file is (a link too). */
export function printedLocalFileOf(workspace: SettingsWorkspace): string {
	return join(realPathOf(workspace.root), LOCAL_FILE_NAME)
}

/** What `file` is without following a link: its kind and what it holds. */
function pathSnapshotOf(file: string): PathSnapshot {
	let stat
	try {
		stat = lstatSync(file)
	} catch {
		return { kind: 'absent' }
	}
	if (stat.isSymbolicLink())
		return { kind: 'link', target: readlinkSync(file), text: textOrAbsent(file) }
	if (stat.isDirectory()) return { kind: 'folder', entries: readdirSync(file) }
	return { kind: 'file', text: readFileSync(file, 'utf8') }
}

/** The local file, the other settings files, `.gitignore` and `.git/info/exclude` of a repository as they are now. */
export function snapshotOf(workspace: SettingsWorkspace): RepositorySnapshot {
	return {
		localFile: pathSnapshotOf(workspace.localFile),
		otherFiles: otherFilesOf(workspace),
		gitignore: textOrAbsent(join(workspace.root, '.gitignore')),
		exclude: textOrAbsent(join(commonGitFolderOf(workspace.root), 'info', 'exclude')),
	}
}

/** What a link of the local file leads to: nothing yet (`dangling`) or a file holding `LOCAL_TEXT`. */
export function linkedWorkspaceOf(params: { dangling: boolean }): SettingsWorkspace {
	const workspace = createSettingsWorkspace({ ignored: true })
	const target = join(temporaryFolder('dialecte-link-target-'), 'target.yml')
	if (!params.dangling) writeFileSync(target, LOCAL_TEXT)
	symlinkSync(target, workspace.localFile)
	return workspace
}

/** A repository whose local file is a folder. */
export function folderWorkspaceOf(): SettingsWorkspace {
	const workspace = createSettingsWorkspace({ ignored: true })
	mkdirSync(workspace.localFile)
	return workspace
}

/** A repository whose index lists the local file, committed, staged only, or committed and deleted from the tree. */
export function trackedWorkspaceOf(params: {
	how: 'committed' | 'staged' | 'deleted'
}): SettingsWorkspace {
	const workspace = createSettingsWorkspace({ ignored: true, local: LOCAL_TEXT })
	if (params.how === 'staged') {
		git({ root: workspace.root, args: ['add', '-f', '--', LOCAL_FILE_NAME] })
		return workspace
	}
	trackLocalFile(workspace)
	if (params.how === 'deleted') rmSync(workspace.localFile)
	return workspace
}

/** A repository no rule ignores, the local file present (`LOCAL_TEXT`) or absent. */
export function exposedWorkspaceOf(params: { present: boolean }): SettingsWorkspace {
	return createSettingsWorkspace({
		ignored: false,
		...(params.present ? { local: LOCAL_TEXT } : {}),
	})
}

/** A repository whose `core.excludesFile` names a folder. */
export function brokenExcludesWorkspaceOf(): SettingsWorkspace {
	const workspace = createSettingsWorkspace({ ignored: false, local: LOCAL_TEXT })
	git({
		root: workspace.root,
		args: ['config', '--local', 'core.excludesFile', temporaryFolder('dialecte-excludes-')],
	})
	return workspace
}

/** A repository whose `.git/index` holds bytes that are no index. */
export function garbageIndexWorkspaceOf(): SettingsWorkspace {
	const workspace = createSettingsWorkspace({ ignored: true, local: LOCAL_TEXT })
	writeFileSync(join(commonGitFolderOf(workspace.root), 'index'), 'not an index')
	return workspace
}

/** `text` as a pattern source that matches it only. */
export function escapedOf(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
