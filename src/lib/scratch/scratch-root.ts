import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'

import { HOOK_TEMPORARY_FOLDER_PREFIX } from '../handover/handover.constants.ts'
import { WORKTREES_FOLDER } from '../workspace.constants.ts'
import { findWorkspace } from '../workspace.ts'
import {
	LONGEST_TOOL_SOCKET_SUFFIX,
	POSIX_HOOK_FOLDER_ROOT,
	SCRATCH_VARIABLE,
	SOCKET_PATH_LIMIT,
	SYSTEM_SCRATCH_FOLDER,
	TEMPORARY_SUFFIX_LENGTH,
	WORKSPACE_SCRATCH_FOLDER,
} from './scratch.constants.ts'

import type { ScratchContext } from './scratch.types.ts'

/**
 * The one folder every temporary folder of the cli is made in: `DIALECTE_SCRATCH` when set; else the workspace's
 * `.worktrees/_scratch` (the volume of the worktrees, the pool and the trash); else `dialecte-scratch` in the
 * system's temporary folder.
 */
export function scratchRoot(params: ScratchContext = {}): string {
	const chosen = explicitScratchRoot(params.env ?? process.env)
	if (chosen) return chosen
	const workspace = findWorkspace(params.cwd ?? process.cwd())
	return workspace === undefined
		? join(systemTemporaryFolder(), SYSTEM_SCRATCH_FOLDER)
		: join(workspace, WORKTREES_FOLDER, WORKSPACE_SCRATCH_FOLDER)
}

/** The system's temporary folder: read only here and by the readers of the scratch earlier versions left there. */
export function systemTemporaryFolder(): string {
	return tmpdir()
}

/** The non-empty `DIALECTE_SCRATCH` of `env`, else `undefined`. */
function explicitScratchRoot(env: NodeJS.ProcessEnv): string | undefined {
	return env[SCRATCH_VARIABLE] || undefined
}

/**
 * The folder a rehearsal hook's temporary folder (`TMPDIR`, `dlt-hook-<random>`) is made in, short by contract: tsx's
 * IPC socket under it stays under the system's socket path limit. POSIX: the explicit scratch root (`DIALECTE_SCRATCH`)
 * when it is absolute and fits, else `/tmp`. Windows: null (the hook's folder is the rehearsal folder's `.tmp`). Pure.
 */
export function hookFolderRoot(params: {
	platform: NodeJS.Platform
	env: NodeJS.ProcessEnv
}): string | null {
	if (params.platform === 'win32') return null
	const explicit = explicitScratchRoot(params.env)
	if (explicit === undefined || !isAbsolute(explicit)) return POSIX_HOOK_FOLDER_ROOT
	const longestSocket =
		join(explicit, HOOK_TEMPORARY_FOLDER_PREFIX + 'X'.repeat(TEMPORARY_SUFFIX_LENGTH)) +
		LONGEST_TOOL_SOCKET_SUFFIX
	return Buffer.byteLength(longestSocket) < SOCKET_PATH_LIMIT ? explicit : POSIX_HOOK_FOLDER_ROOT
}
