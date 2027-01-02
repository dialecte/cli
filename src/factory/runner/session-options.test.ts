/**
 * Session options per profile and the capabilities (design SO4-A sections 2 and 5, cases A-5 to A-8): a config goes
 * through the Claude profile as agent-side options (no settings sources, no bypass, no plan mode, nothing
 * auto-allowed, every shell command asked, a sandbox failing closed), the generic profile refuses what it cannot carry, and the
 * `initialize` capabilities become booleans a station requirement is checked against.
 */
import { CLAUDE_TOOLS_BY_ACCESS } from '../../lib/stations/station-agents.constants.ts'
import { capabilitiesOf, requirementFaults } from './capabilities.ts'
import { PROFILES } from './profiles/profiles.constants.ts'

import { describe, expect, it } from 'vitest'

import type { AgentCapabilities, StationRequirement } from './runner.types.ts'
import type { McpServerSpec, SessionConfig, VendorProfile } from './session-options.types.ts'

type ProbedProfile = VendorProfile & { ranAndFailed?: VendorProfile['loadsSkill'] }
const CLAUDE_CODE_PROFILE: ProbedProfile = PROFILES['claude-code']
const ACP_GENERIC_PROFILE: ProbedProfile = PROFILES['acp-generic']

const ALL_CAPABILITIES: AgentCapabilities = {
	load: true,
	resume: true,
	close: true,
	list: true,
	mcpHttp: true,
	mcpSse: true,
	sandbox: true,
}

const SERVER_A: McpServerSpec = {
	name: 'server-a',
	command: 'server-a-bin',
	args: ['--x'],
	env: { K: 'v' },
}

/** The same server as the ACP session request carries it. */
const ACP_SERVER_A = {
	name: 'server-a',
	command: 'server-a-bin',
	args: ['--x'],
	env: [{ name: 'K', value: 'v' }],
}

const EDIT_CONFIG: SessionConfig = {
	access: 'edit',
	writeRoots: ['/work/tree', '/work/scratch'],
	sandbox: 'required',
	mcpServers: [],
	allow: [],
	deny: [],
}

const REVIEW_CONFIG: SessionConfig = {
	access: 'review',
	writeRoots: [],
	sandbox: 'none',
	mcpServers: [],
	allow: [],
	deny: ['Bash(curl:*)'],
}

/** Every shell command is asked for, and none written inside a skill runs. */
const ASKING_SETTINGS = {
	permissions: { ask: ['Bash'] },
	disableSkillShellExecution: true,
	autoMemoryEnabled: false,
}

/** The request a profile answers: the config with every capability offered. */
function requestOf(config: SessionConfig) {
	return { config, capabilities: ALL_CAPABILITIES }
}

describe('claude-code profile sessionOptions', () => {
	it('edit + sandbox required -> isolated, bypass off, plan mode removed, nothing auto-allowed, every shell command asked, those of the sandbox too, sandbox failing closed on the write roots', () => {
		expect(CLAUDE_CODE_PROFILE.sessionOptions(requestOf(EDIT_CONFIG))).toEqual({
			mcpServers: [],
			meta: {
				claudeCode: {
					options: {
						settingSources: [],
						allowDangerouslySkipPermissions: false,
						tools: CLAUDE_TOOLS_BY_ACCESS.edit,
						allowedTools: [],
						disallowedTools: ['EnterPlanMode'],
						settings: ASKING_SETTINGS,
						sandbox: {
							enabled: true,
							failIfUnavailable: true,
							allowUnsandboxedCommands: false,
							autoAllowBashIfSandboxed: false,
							filesystem: { allowWrite: ['/work/tree', '/work/scratch'] },
						},
					},
				},
			},
		})
	})

	it('review + deny Bash(curl:*), sandbox none -> no Write or Edit in tools, the deny kept, every shell command asked, no sandbox block', () => {
		expect(CLAUDE_CODE_PROFILE.sessionOptions(requestOf(REVIEW_CONFIG))).toStrictEqual({
			mcpServers: [],
			meta: {
				claudeCode: {
					options: {
						settingSources: [],
						allowDangerouslySkipPermissions: false,
						tools: CLAUDE_TOOLS_BY_ACCESS.review,
						allowedTools: [],
						disallowedTools: ['Bash(curl:*)', 'EnterPlanMode'],
						settings: ASKING_SETTINGS,
					},
				},
			},
		})
	})

	it('read access, which has no shell tool -> the same settings', () => {
		const config: SessionConfig = { ...REVIEW_CONFIG, access: 'read', deny: [] }
		expect(CLAUDE_CODE_PROFILE.sessionOptions(requestOf(config))).toStrictEqual({
			mcpServers: [],
			meta: {
				claudeCode: {
					options: {
						settingSources: [],
						allowDangerouslySkipPermissions: false,
						tools: CLAUDE_TOOLS_BY_ACCESS.read,
						allowedTools: [],
						disallowedTools: ['EnterPlanMode'],
						settings: ASKING_SETTINGS,
					},
				},
			},
		})
	})

	it('one server with env -> the server in the ACP shape, next to the options', () => {
		const config: SessionConfig = { ...REVIEW_CONFIG, deny: [], mcpServers: [SERVER_A] }
		expect(CLAUDE_CODE_PROFILE.sessionOptions(requestOf(config))).toMatchObject({
			mcpServers: [ACP_SERVER_A],
		})
	})

	it('review -> no Write and no Edit among the tools', () => {
		expect(CLAUDE_CODE_PROFILE.sessionOptions(requestOf(REVIEW_CONFIG))).toMatchObject({
			meta: { claudeCode: { options: { tools: expect.not.arrayContaining(['Write', 'Edit']) } } },
		})
	})

	it('an allowed tool name -> added to tools, still nothing in allowedTools', () => {
		const config: SessionConfig = { ...REVIEW_CONFIG, deny: [], allow: ['WebFetch'] }
		expect(CLAUDE_CODE_PROFILE.sessionOptions(requestOf(config))).toMatchObject({
			meta: {
				claudeCode: {
					options: {
						tools: [...CLAUDE_TOOLS_BY_ACCESS.review, 'WebFetch'],
						allowedTools: [],
					},
				},
			},
		})
	})

	it('a denied tool name of the access -> removed from tools, listed in disallowedTools before EnterPlanMode', () => {
		const config: SessionConfig = { ...EDIT_CONFIG, deny: ['Write'] }
		expect(CLAUDE_CODE_PROFILE.sessionOptions(requestOf(config))).toMatchObject({
			meta: {
				claudeCode: {
					options: {
						tools: CLAUDE_TOOLS_BY_ACCESS.edit.filter((tool) => tool !== 'Write'),
						disallowedTools: ['Write', 'EnterPlanMode'],
					},
				},
			},
		})
	})

	it('allow holding a tool pattern -> tool-pattern-in-allow naming it', () => {
		const config: SessionConfig = { ...REVIEW_CONFIG, deny: [], allow: ['Bash(git:*)'] }
		expect(CLAUDE_CODE_PROFILE.sessionOptions(requestOf(config))).toMatchObject({
			refusal: 'tool-pattern-in-allow',
			line: expect.stringContaining('Bash(git:*)'),
		})
	})
})

const GENERIC_REFUSED = [
	{ description: 'sandbox required', config: { ...EDIT_CONFIG } },
	{ description: 'a deny list', config: { ...REVIEW_CONFIG, deny: ['Bash(curl:*)'] } },
	{ description: 'an allow list', config: { ...REVIEW_CONFIG, deny: [], allow: ['WebFetch'] } },
]

describe('acp-generic profile loadsSkill', () => {
	it('a call that names the Skill tool -> false: the profile reads no tool name', () => {
		const update = {
			sessionUpdate: 'tool_call',
			toolCallId: 'call-1',
			_meta: { claudeCode: { toolName: 'Skill' } },
		}
		expect(ACP_GENERIC_PROFILE.loadsSkill({ update })).toBe(false)
	})
})

/** The update of a failed shell call, changed by `fields`. */
function failedShellOf(fields: Record<string, unknown>) {
	return {
		sessionUpdate: 'tool_call_update',
		toolCallId: 'call-1',
		status: 'failed',
		_meta: { claudeCode: { toolName: 'Bash' } },
		...fields,
	}
}

const LS_OUTPUT = 'Exit code 1\nls: missing-folder: No such file or directory'
const FAILED_LS = failedShellOf({ rawOutput: LS_OUTPUT })

describe('profile ranAndFailed: a failed update -> whether its call ran all the same', () => {
	it.each([
		{ name: 'an exit code, then more text -> true', update: FAILED_LS, expected: true },
		{
			name: 'an exit code alone -> true',
			update: failedShellOf({ rawOutput: 'Exit code 127' }),
			expected: true,
		},
		{
			name: 'the first update of a denied command, with no result text -> false',
			update: failedShellOf({
				_meta: {
					claudeCode: {
						toolName: 'Bash',
						toolResponse: { decisionReasonType: 'subcommandResults' },
					},
				},
			}),
			expected: false,
		},
		{
			name: 'a refused command, marked as not run -> false',
			update: failedShellOf({
				_meta: { claudeCode: { toolName: 'Bash', nonExecutionKind: 'permission-rule' } },
				rawOutput: 'User refused permission to run tool',
			}),
			expected: false,
		},
		{
			name: 'another tool whose text starts with an exit code -> false',
			update: failedShellOf({
				_meta: { claudeCode: { toolName: 'Edit' } },
				rawOutput: LS_OUTPUT,
			}),
			expected: false,
		},
		{
			name: 'no tool named and no result text -> false',
			update: failedShellOf({ _meta: undefined }),
			expected: false,
		},
		{
			name: 'a completed command that printed an exit code -> false',
			update: failedShellOf({ status: 'completed', rawOutput: 'Exit code 1' }),
			expected: false,
		},
		{
			name: 'an exit code on the second line only -> false',
			update: failedShellOf({ rawOutput: 'the command said\nExit code 1' }),
			expected: false,
		},
	])('claude-code, $name', ({ update, expected }) => {
		expect(CLAUDE_CODE_PROFILE.ranAndFailed?.({ update })).toBe(expected)
	})

	it('acp-generic, an exit code, then more text -> false: the profile reads no result', () => {
		expect(ACP_GENERIC_PROFILE.ranAndFailed?.({ update: FAILED_LS })).toBe(false)
	})
})

describe('acp-generic profile sessionOptions', () => {
	it.each(GENERIC_REFUSED)('$description -> profile-cannot-carry, never dropped', ({ config }) => {
		expect(
			ACP_GENERIC_PROFILE.sessionOptions({ config, capabilities: ALL_CAPABILITIES }),
		).toMatchObject({ refusal: 'profile-cannot-carry' })
	})

	it('no sandbox and no tool list, one server with env -> the server in the ACP shape, no meta', () => {
		const config: SessionConfig = { ...REVIEW_CONFIG, deny: [], mcpServers: [SERVER_A] }
		expect(
			ACP_GENERIC_PROFILE.sessionOptions({ config, capabilities: ALL_CAPABILITIES }),
		).toStrictEqual({ mcpServers: [ACP_SERVER_A] })
	})
})

const CAPABILITY_CASES = [
	{
		description: 'resume, close, list, load, http and sse all offered, Claude profile -> all true',
		agentCapabilities: {
			loadSession: true,
			mcpCapabilities: { http: true, sse: true },
			sessionCapabilities: { resume: {}, close: {}, list: {} },
		},
		profile: CLAUDE_CODE_PROFILE,
		expected: ALL_CAPABILITIES,
	},
	{
		description: 'nothing offered, generic profile -> all false, sandbox from the profile',
		agentCapabilities: {},
		profile: ACP_GENERIC_PROFILE,
		expected: {
			load: false,
			resume: false,
			close: false,
			list: false,
			mcpHttp: false,
			mcpSse: false,
			sandbox: false,
		},
	},
	{
		description:
			'no sessionCapabilities.resume, loadSession offered, http only -> resume false, load true',
		agentCapabilities: {
			loadSession: true,
			mcpCapabilities: { http: true },
			sessionCapabilities: { close: {} },
		},
		profile: CLAUDE_CODE_PROFILE,
		expected: { ...ALL_CAPABILITIES, resume: false, list: false, mcpSse: false },
	},
	{
		description: 'loadSession false, resume offered -> load false, resume true',
		agentCapabilities: { loadSession: false, sessionCapabilities: { resume: {} } },
		profile: ACP_GENERIC_PROFILE,
		expected: {
			load: false,
			resume: true,
			close: false,
			list: false,
			mcpHttp: false,
			mcpSse: false,
			sandbox: false,
		},
	},
]

describe('capabilitiesOf', () => {
	it.each(CAPABILITY_CASES)('$description', ({ agentCapabilities, profile, expected }) => {
		expect(capabilitiesOf({ agentCapabilities, profile })).toEqual(expected)
	})
})

const NO_RESUME: AgentCapabilities = { ...ALL_CAPABILITIES, resume: false }

const REQUIREMENT_CASES: {
	description: string
	requires: readonly StationRequirement[]
	capabilities: AgentCapabilities
	refused: string[]
}[] = [
	{
		description: 'requires resume on an agent without it -> requirement-missing naming resume',
		requires: ['resume'],
		capabilities: NO_RESUME,
		refused: ['resume'],
	},
	{
		description: 'requires resume and close, both offered -> nothing missing',
		requires: ['resume', 'close'],
		capabilities: ALL_CAPABILITIES,
		refused: [],
	},
	{
		description: 'requires mcp-http and sandbox on an agent with neither -> both missing, in order',
		requires: ['mcp-http', 'sandbox'],
		capabilities: { ...ALL_CAPABILITIES, mcpHttp: false, sandbox: false },
		refused: ['mcp-http', 'sandbox'],
	},
	{
		description: 'requires load on an agent without it -> requirement-missing naming load',
		requires: ['load'],
		capabilities: { ...ALL_CAPABILITIES, load: false },
		refused: ['load'],
	},
	{
		description: 'requires close on an agent without it -> requirement-missing naming close',
		requires: ['close'],
		capabilities: { ...ALL_CAPABILITIES, close: false },
		refused: ['close'],
	},
]

describe('requirementFaults', () => {
	it.each(REQUIREMENT_CASES)('$description', ({ requires, capabilities, refused }) => {
		expect(
			requirementFaults({ requires, capabilities }).map(
				(fault) => fault.refusal + ':' + requires.find((name) => fault.line.includes(name)),
			),
		).toEqual(refused.map((name) => 'requirement-missing:' + name))
	})
})
