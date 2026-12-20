import type { AgentCapabilityName, StationRequirement } from './runner.types.ts'

/** The capability a station requirement asks for. */
export const CAPABILITY_OF_REQUIREMENT: Readonly<Record<StationRequirement, AgentCapabilityName>> =
	{
		resume: 'resume',
		load: 'load',
		close: 'close',
		'mcp-http': 'mcpHttp',
		sandbox: 'sandbox',
	}
