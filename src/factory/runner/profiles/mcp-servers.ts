import type { AcpMcpServer, McpServerSpec } from '../session-options.types.ts'

/** The servers of a config in the ACP session request shape (env as name/value pairs). */
export function acpMcpServersOf(params: { servers: readonly McpServerSpec[] }): AcpMcpServer[] {
	return params.servers.map(function acpServerOf(server) {
		return {
			name: server.name,
			command: server.command,
			args: server.args,
			env: Object.entries(server.env).map(function pairOf([name, value]) {
				return { name, value }
			}),
		}
	})
}
