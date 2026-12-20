import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import { CAPABILITY_OF_REQUIREMENT } from './capabilities.constants.ts'
import { refusalOf } from './refusal.ts'

import type {
	AgentCapabilities,
	AgentCapabilityName,
	RunnerRefusal,
	StationRequirement,
} from './runner.types.ts'
import type { VendorProfile } from './session-options.types.ts'

/** `initialize.agentCapabilities` as normalised booleans; `sandbox` comes from the profile. */
export function capabilitiesOf(params: {
	agentCapabilities: unknown
	profile: VendorProfile
}): AgentCapabilities {
	const offered = isRecord(params.agentCapabilities) ? params.agentCapabilities : {}
	const mcp = isRecord(offered.mcpCapabilities) ? offered.mcpCapabilities : {}
	const session = isRecord(offered.sessionCapabilities) ? offered.sessionCapabilities : {}
	return {
		load: offered.loadSession === true,
		resume: isRecord(session.resume),
		close: isRecord(session.close),
		list: isRecord(session.list),
		mcpHttp: mcp.http === true,
		mcpSse: mcp.sse === true,
		sandbox: params.profile.sandbox,
	}
}

/** One `requirement-missing` refusal per station requirement the capabilities do not hold. */
export function requirementFaults(params: {
	requires: readonly StationRequirement[]
	capabilities: AgentCapabilities
}): readonly RunnerRefusal[] {
	const { requires, capabilities } = params
	return requires
		.filter(function isMissing(requirement) {
			return !capabilities[CAPABILITY_OF_REQUIREMENT[requirement]]
		})
		.map(function faultOf(requirement) {
			return refusalOf({ refusal: 'requirement-missing', detail: requirement })
		})
}

/** One `agent-drifted` refusal per capability the row expects and the agent lacks. */
export function expectationFaults(params: {
	expects: readonly AgentCapabilityName[]
	capabilities: AgentCapabilities
}): readonly RunnerRefusal[] {
	const { expects, capabilities } = params
	return expects
		.filter(function isLacking(name) {
			return !capabilities[name]
		})
		.map(function faultOf(name) {
			return refusalOf({ refusal: 'agent-drifted', detail: name })
		})
}
