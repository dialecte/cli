/** What one `set` call did: the answer (null when it threw), the name of a throw, every warning and stderr text. */
export type CapturedSet = {
	thrown: string | null
	warnings: string[]
	stderr: string[]
	answer: { exitCode: number; lines: string[] } | null
}

/** A forbidden list `set` cannot read, as its refusal line names it. */
export type ListRefusal = { file: string; line: number; problem: string }

import type { SettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.types.ts'

export type ListCase = {
	name: string
	/** The text of config.yml. */
	personal?: string
	/** The user file of the forbidden words: its text, or a folder. */
	userList?: string
	argv: string[]
	/** The texts no printed line, warning or stderr text may hold. */
	leakWords: string[]
}

export type UnreadableCase = ListCase & {
	/** The file the refusal names. */
	file: (workspace: SettingsWorkspace) => string
	/** Whether the line number it names is the expected one. */
	lineFits: (line: number) => boolean
	/** How the problem it names starts, for the file it names. */
	problemStart: (file: string) => string
}
