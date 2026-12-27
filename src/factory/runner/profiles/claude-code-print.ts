/** The words of the Claude agent's print form. */
import { CLAUDE_TOOLS_BY_ACCESS } from '../../../lib/stations/station-agents.constants.ts'
import { refusalOf } from '../refusal.ts'
import { CLAUDE_PLAN_MODE_TOOL } from './claude-code-profile.constants.ts'

import type { ResolvedTier, RunnerRefusal, VendorProfileId } from '../runner.types.ts'
import type { SessionConfig } from '../session-options.types.ts'

/**
 * The words of `claude -p` for a session config, or the refusal of a config the print form cannot carry. The print
 * form has no permission path, so shell commands are denied.
 */
export function printWordsOf(params: {
	profile: VendorProfileId
	resolved: ResolvedTier
	config: SessionConfig
}): readonly string[] | RunnerRefusal {
	const { profile, resolved, config } = params
	const uncarried = [
		...(profile === 'claude-code' ? [] : [`the profile ${profile} has no print form`]),
		...(config.sandbox === 'required' ? ['a required sandbox'] : []),
		...(config.mcpServers.length > 0 ? ['MCP servers'] : []),
	]
	if (uncarried.length > 0) {
		return refusalOf({ refusal: 'profile-cannot-carry', detail: uncarried.join(', ') })
	}
	const denied = [...new Set(['Bash', ...config.deny, CLAUDE_PLAN_MODE_TOOL])]
	const allowed = CLAUDE_TOOLS_BY_ACCESS[config.access].filter(function isKept(tool) {
		return !denied.includes(tool)
	})
	return [
		'-p',
		'--output-format',
		'json',
		'--model',
		resolved.model,
		...(resolved.effort === undefined ? [] : ['--effort', resolved.effort]),
		'--permission-mode',
		'default',
		'--setting-sources',
		'',
		'--allowedTools',
		allowed.join(','),
		'--disallowedTools',
		denied.join(','),
	]
}
