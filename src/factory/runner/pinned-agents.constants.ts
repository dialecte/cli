import type { PinnedAgent } from './runner.types.ts'

/** The shipped rows: the Claude row only. Another ACP agent is one more row with `profile: 'acp-generic'`. */
export const PINNED_AGENTS: readonly PinnedAgent[] = [
	{
		schema: 1,
		id: 'claude-agent-acp',
		command: 'claude-agent-acp',
		args: [],
		env: { CLAUDE_AGENT_ACP_PROTOCOL: 'v1' },
		adapterVersion: '0.118.1',
		protocolVersion: 1,
		profile: 'claude-code',
		expects: ['load', 'resume', 'close', 'list'],
	},
]
