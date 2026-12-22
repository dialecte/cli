// Generated from pinned-agent.schema.json by npm run schema:generate. Do not edit.

export type PinnedAgent = {
	schema: 1
	id: string
	command: string
	args: readonly string[]
	env: { readonly [key: string]: string }
	adapterVersion: string
	protocolVersion: number
	profile: 'claude-code' | 'acp-generic'
	expects: readonly ('load' | 'resume' | 'close' | 'list' | 'mcpHttp' | 'mcpSse' | 'sandbox')[]
}
