import type { ConfigWorkspace } from '../../../test/config-workspace.types.ts'

/** What `callOf` takes: the workspace a call runs on and its words. */
export type ConfigCallParams = {
	workspace: ConfigWorkspace
	argv: string[]
	environment?: Readonly<Record<string, string | undefined>>
	platform?: NodeJS.Platform
	/** The folder the command runs from (the repository root by default). */
	cwd?: string
}

/** What an action did: its result or the name of what it threw, and every warning and stderr text it caused. */
export type CapturedOutput<Result> = {
	outcome: { result: Result } | { thrown: string }
	warnings: string[]
	stderr: string[]
}
