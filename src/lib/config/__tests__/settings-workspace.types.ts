import type { ConfigWorkspace } from '../../../../test/config-workspace.types.ts'

/** A config workspace that also holds the repository's local file and policy file. */
export type SettingsWorkspace = ConfigWorkspace & {
	/** `<root>/.dialecterc.local`, the main checkout's top. */
	localFile: string
	/** `<git common dir>/dialecte-policy.json`. */
	policyFile: string
}

export type SettingsWorkspaceParams = {
	/** The text of `.dialecterc.local`. */
	local?: string
	/** The text of the policy file. */
	policy?: string
	project?: string
	personal?: string
	origin?: string | null
	/**
	 * Whether a rule in the repository's `.git/info/exclude` ignores `.dialecterc.local` (default true). The repository's
	 * `core.excludesFile` is an empty file either way, so a machine's own global ignore never decides a case.
	 */
	ignored?: boolean
}
