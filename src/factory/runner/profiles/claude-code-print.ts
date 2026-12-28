/** The words of the Claude agent's print form. */
import { CLAUDE_TOOLS_BY_ACCESS } from '../../../lib/stations/station-agents.constants.ts'
import { refusalOf } from '../refusal.ts'
import { CLAUDE_ASKING_SETTINGS, CLAUDE_PLAN_MODE_TOOL } from './claude-code-profile.constants.ts'

import type { ResolvedTier, RunnerRefusal, VendorProfileId } from '../runner.types.ts'
import type { SessionConfig } from '../session-options.types.ts'

/**
 * The words of `claude -p` for a session config, or the refusal of a config the print form cannot carry. The print
 * form has no permission path, so shell commands are denied. The agent program itself bounds the file tools: it
 * reads the working folder and `readFolders`, writes the working folder, and is handed no MCP server.
 */
export function printWordsOf(params: {
	profile: VendorProfileId
	resolved: ResolvedTier
	config: SessionConfig
	/** The absolute folders read outside the working folder; none of them is written. */
	readFolders: readonly string[]
	/** `stream-json` prints one line per message, each tool result among them. */
	output?: 'json' | 'stream-json'
}): readonly string[] | RunnerRefusal {
	const { profile, resolved, config, readFolders, output = 'json' } = params
	const uncarried = [
		...(profile === 'claude-code' ? [] : [`the profile ${profile} has no print form`]),
		...(config.sandbox === 'required' ? ['a required sandbox'] : []),
		...(config.mcpServers.length > 0 ? ['MCP servers'] : []),
	]
	if (uncarried.length > 0) {
		return refusalOf({ refusal: 'profile-cannot-carry', detail: uncarried.join(', ') })
	}
	const denied = [...new Set(['Bash', ...config.deny, CLAUDE_PLAN_MODE_TOOL])]
	const tools = CLAUDE_TOOLS_BY_ACCESS[config.access].filter(function isKept(tool) {
		return !denied.includes(tool)
	})
	return [
		'-p',
		'--output-format',
		output,
		// the agent prints the stream form only when verbose
		...(output === 'stream-json' ? ['--verbose'] : []),
		'--model',
		resolved.model,
		...(resolved.effort === undefined ? [] : ['--effort', resolved.effort]),
		'--permission-mode',
		'default',
		'--setting-sources',
		'',
		'--settings',
		printSettingsOf({ readFolders }),
		'--strict-mcp-config',
		'--tools',
		tools.join(','),
		'--allowedTools',
		approvedOf({ tools }).join(','),
		'--disallowedTools',
		denied.join(','),
	]
}

/**
 * The settings the print form hands over: the asking ones, both blocks outside the working folder with
 * `readFolders` exempt from the read one, and neither the account's connectors nor the built-in artifacts server.
 */
function printSettingsOf(params: { readFolders: readonly string[] }): string {
	return JSON.stringify({
		...CLAUDE_ASKING_SETTINGS,
		disableClaudeAiConnectors: true,
		enableArtifact: false,
		permissions: {
			...CLAUDE_ASKING_SETTINGS.permissions,
			blockReadsOutsideWorkingDirectories: true,
			blockWritesOutsideWorkingDirectories: true,
			blockReadsExemptPaths: params.readFolders,
		},
	})
}

/** The tools approved by name: no write one is, `Edit` standing for both by a rule anchored at the session's folder. */
function approvedOf(params: { tools: readonly string[] }): readonly string[] {
	return params.tools
		.filter(function isNotWrite(tool) {
			return tool !== 'Write'
		})
		.map(function anchored(tool) {
			return tool === 'Edit' ? 'Edit(/**)' : tool
		})
}
