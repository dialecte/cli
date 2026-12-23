import type { SettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.types.ts'

/** One way the local file or the policy refuses a write: its workspace and the whole line `set` prints for it. */
export type GuardedCase = {
	name: string
	/** The words `set` is called with, when a case needs its own (default: a text for `editor`). */
	argv?: string[]
	/** Makes the repository the case runs in. */
	workspaceOf: () => SettingsWorkspace
	/** The one line `set` prints, the paths of the workspace in it as real paths. */
	lineOf: (workspace: SettingsWorkspace) => string
}

/** What a path holds: nothing, a file's text, a folder's entries, or a link's target and what it leads to. */
export type PathSnapshot =
	| { kind: 'absent' }
	| { kind: 'file'; text: string }
	| { kind: 'folder'; entries: string[] }
	| { kind: 'link'; target: string; text: string | null }

/** Everything a refused `set` must leave as it was. */
export type RepositorySnapshot = {
	localFile: PathSnapshot
	otherFiles: (string | null)[]
	gitignore: string | null
	exclude: string | null
}
