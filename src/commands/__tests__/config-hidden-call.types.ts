import type { SettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.types.ts'

/** A workspace of a refusal case, the folder the command runs from and the file the refusal line names. */
export type HiddenRefusalSetup = {
	workspace: SettingsWorkspace
	cwd?: string
	/** The file as the refusal line prints it (`git` when git cannot locate the repository). */
	file: string
	/** The line the refusal line prints. */
	line: number
}

/** One `get` of a key hidden by a refused file. */
export type HiddenRefusalCase = {
	name: string
	key: string
	setup: () => HiddenRefusalSetup
}

/** What one call printed, and whether a word shows anywhere in it. */
export type SilentCall = {
	exitCode: number | undefined
	lines: string[]
	json: unknown
	leaked: boolean
}
