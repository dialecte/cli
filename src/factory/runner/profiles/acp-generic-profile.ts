import { refusalOf } from '../refusal.ts'
import { acpMcpServersOf } from './mcp-servers.ts'

import type { AcpSessionUpdate, AgentCapabilities, RunnerRefusal } from '../runner.types.ts'
import type { SessionConfig, SessionOptions } from '../session-options.types.ts'

/** The generic profile's options: servers only; a sandbox or a tool list is refused, never dropped. */
export function genericSessionOptions(params: {
	config: SessionConfig
	capabilities: AgentCapabilities
}): SessionOptions | RunnerRefusal {
	const { config } = params
	const uncarried = [
		config.sandbox === 'required' && 'sandbox',
		config.allow.length > 0 && 'allow',
		config.deny.length > 0 && 'deny',
	].filter(Boolean)
	if (uncarried.length > 0)
		return refusalOf({ refusal: 'profile-cannot-carry', detail: uncarried.join(', ') })
	return { mcpServers: acpMcpServersOf({ servers: config.mcpServers }) }
}

/** The generic profile reads no per-model usage. */
export function genericServedModelsOf(_params: { promptResult: unknown }): readonly string[] {
	return []
}

/** The generic profile reads no tool name, so no call is known to load a skill. */
export function genericLoadsSkill(_params: { update: AcpSessionUpdate }): boolean {
	return false
}

/** The generic profile reads no tool result, so no failed call is known to have run. */
export function genericRanAndFailed(_params: { update: AcpSessionUpdate }): boolean {
	return false
}
