import { CLAUDE_TOOLS_BY_ACCESS } from '../../../lib/stations/station-agents.constants.ts'
import { isRecord } from '../../is-record.ts'
import { refusalOf } from '../refusal.ts'
import {
	CLAUDE_ASKING_SETTINGS,
	CLAUDE_META_KEY,
	CLAUDE_PLAN_MODE_TOOL,
	CLAUDE_SKILL_TOOL,
} from './claude-code-profile.constants.ts'
import { acpMcpServersOf } from './mcp-servers.ts'

import type { AcpSessionUpdate, AgentCapabilities, RunnerRefusal } from '../runner.types.ts'
import type { SessionConfig, SessionOptions } from '../session-options.types.ts'

/** The `session/new`, `resume` and `load` options of the Claude profile. */
export function claudeSessionOptions(params: {
	config: SessionConfig
	capabilities: AgentCapabilities
}): SessionOptions | RunnerRefusal {
	const { config } = params
	const pattern = config.allow.find(function isPattern(tool) {
		return tool.includes('(')
	})
	if (pattern !== undefined) return refusalOf({ refusal: 'tool-pattern-in-allow', detail: pattern })

	const tools = [...new Set([...CLAUDE_TOOLS_BY_ACCESS[config.access], ...config.allow])].filter(
		function isKept(tool) {
			return !config.deny.includes(tool)
		},
	)
	return {
		mcpServers: acpMcpServersOf({ servers: config.mcpServers }),
		meta: {
			[CLAUDE_META_KEY]: {
				options: {
					settingSources: [],
					allowDangerouslySkipPermissions: false,
					tools,
					allowedTools: [],
					disallowedTools: [...config.deny, CLAUDE_PLAN_MODE_TOOL],
					settings: CLAUDE_ASKING_SETTINGS,
					...(config.sandbox === 'required' && {
						sandbox: {
							enabled: true,
							failIfUnavailable: true,
							allowUnsandboxedCommands: false,
							autoAllowBashIfSandboxed: false,
							filesystem: { allowWrite: config.writeRoots },
						},
					}),
				},
			},
		},
	}
}

/** The model names a prompt result reports as served (`_meta.quota.model_usage[].model`). */
export function quotaServedModelsOf(params: { promptResult: unknown }): readonly string[] {
	const { promptResult } = params
	if (!isRecord(promptResult) || !isRecord(promptResult._meta)) return []
	const { quota } = promptResult._meta
	if (!isRecord(quota) || !Array.isArray(quota.model_usage)) return []
	const names = quota.model_usage.flatMap(function nameOf(usage: unknown) {
		return isRecord(usage) && typeof usage.model === 'string' ? [usage.model] : []
	})
	return [...new Set(names)]
}

/** Whether the update is of the Skill tool: the adapter names the tool, the model does not. */
export function claudeLoadsSkill(params: { update: AcpSessionUpdate }): boolean {
	const meta = params.update._meta
	if (!isRecord(meta)) return false
	const vendor = meta[CLAUDE_META_KEY]
	return isRecord(vendor) && vendor.toolName === CLAUDE_SKILL_TOOL
}
