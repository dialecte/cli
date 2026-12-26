import type { HostAdapter } from '../lib/host/host.types.ts'

/** Arguments of the pure orchestrate command, independent of process output and exit. */
export type RunOrchestrateParams = {
	cwd: string
	argv: readonly string[]
	environment: Record<string, string | undefined>
	/** The home folder the state home falls back to; the command's edge passes the real one. */
	home: string
	/** The host `gather` reads; the repository's own vendor when absent. */
	host?: HostAdapter
}
