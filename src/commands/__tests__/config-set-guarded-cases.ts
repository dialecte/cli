/** The ways the local file or the policy refuse a write, as cases: shared by the guarded `config set` tests. */

import { createSetWorkspace } from '../../../test/config-call.ts'
import { realPathOf } from './config-set-call.ts'
import {
	exposedWorkspaceOf,
	folderWorkspaceOf,
	linkedWorkspaceOf,
	printedLocalFileOf,
	trackedWorkspaceOf,
} from './config-set-guarded-call.ts'
import {
	EXPOSED_PROBLEM,
	FOLDER_PROBLEM,
	LINK_PROBLEM,
	NOTHING_WRITTEN,
	POLICY_REPEATED_KEY,
	POLICY_SCHEMA_TWO,
	REPEATED_KEY_PROBLEM,
	SCHEMA_TWO_PROBLEM,
	TRACKED_PROBLEM,
} from './config-set-guarded.constants.ts'
import { SECRET_WORD } from './config-set-private-call.constants.ts'

import type { SettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.types.ts'
import type { GuardedCase } from './config-set-guarded.types.ts'

/** The line of a refusal of the local file: `config set: {file} is {problem}; nothing written`. */
function localFileLine(params: { workspace: SettingsWorkspace; problem: string }): string {
	return `config set: ${printedLocalFileOf(params.workspace)} is ${params.problem}${NOTHING_WRITTEN}`
}

/** The line of a refusal of the policy file: `config set: {policyFile}:{line}: {problem}; nothing written`. */
function policyFileLine(params: {
	workspace: SettingsWorkspace
	line: number
	problem: string
}): string {
	const file = realPathOf(params.workspace.policyFile)
	return `config set: ${file}:${params.line}: ${params.problem}${NOTHING_WRITTEN}`
}

/** Row 5.1: a link to a file, a dangling link (not on Windows, where a link needs a privilege) and a folder. */
export const LINK_CASES: GuardedCase[] = [
	{
		name: 'a link to a file',
		workspaceOf: () => linkedWorkspaceOf({ dangling: false }),
		lineOf: (workspace) => localFileLine({ workspace, problem: LINK_PROBLEM }),
	},
	{
		name: 'a dangling link',
		workspaceOf: () => linkedWorkspaceOf({ dangling: true }),
		lineOf: (workspace) => localFileLine({ workspace, problem: LINK_PROBLEM }),
	},
]

/** Row 5.1: a folder. */
export const FOLDER_CASES: GuardedCase[] = [
	{
		name: 'a folder',
		workspaceOf: folderWorkspaceOf,
		lineOf: (workspace) => localFileLine({ workspace, problem: FOLDER_PROBLEM }),
	},
]

/** Row 5.2: git lists the file, committed, staged only, or committed then deleted from the tree. */
export const TRACKED_CASES: GuardedCase[] = (['committed', 'staged', 'deleted'] as const).map(
	(how) => ({
		name: `a tracked file, ${how === 'staged' ? 'staged only' : how === 'deleted' ? 'committed then deleted' : 'committed'}`,
		workspaceOf: () => trackedWorkspaceOf({ how }),
		lineOf: (workspace) => localFileLine({ workspace, problem: TRACKED_PROBLEM }),
	}),
)

/** Row 5.3: no rule ignores the file, absent or present. */
export const EXPOSED_CASES: GuardedCase[] = [true, false].map((present) => ({
	name: `a file no rule ignores, ${present ? 'present' : 'absent'}`,
	argv: ['set', 'editor', SECRET_WORD],
	workspaceOf: () => exposedWorkspaceOf({ present }),
	lineOf: (workspace) => localFileLine({ workspace, problem: EXPOSED_PROBLEM }),
}))

/** Row 5.6: the policy file refuses itself, a later schema and a repeated key. */
export const POLICY_FILE_CASES: GuardedCase[] = [
	{
		name: 'a policy file with schema 2',
		workspaceOf: () => createSetWorkspace({ policy: POLICY_SCHEMA_TWO }),
		lineOf: (workspace) => policyFileLine({ workspace, line: 2, problem: SCHEMA_TWO_PROBLEM }),
	},
	{
		name: 'a policy file with a repeated key',
		workspaceOf: () => createSetWorkspace({ policy: POLICY_REPEATED_KEY }),
		lineOf: (workspace) => policyFileLine({ workspace, line: 3, problem: REPEATED_KEY_PROBLEM }),
	},
]
