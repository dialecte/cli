import type { StationAccess } from './runner.types.ts'
import type { McpServerSpec, SessionConfig } from './session-options.types.ts'

export type BaseLayer = {
	access: StationAccess
	writeRoots: readonly string[]
	sandbox: 'required' | 'none'
	mcpServers?: readonly McpServerSpec[]
	allow?: readonly string[]
	deny?: readonly string[]
}

/** A pack adds servers, allows and denies; it carries no roots, sandbox, access, mode, model or effort. */
export type PackLayer = {
	name: string
	version: string
	mcpServers?: readonly McpServerSpec[]
	allow?: readonly string[]
	deny?: readonly string[]
}

export type AssembledSessionConfig = {
	config: SessionConfig
	/** The resolved pack set, `name@version`, in fold order. */
	packSet: readonly string[]
}
