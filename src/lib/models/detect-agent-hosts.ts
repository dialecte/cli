import { VENDOR_HOSTS } from './model-tiers.constants.ts'

/** The `agent` ids of the hosts whose process marker is set to a non-empty value in `env`, in table order; none: `[]`. */
export function detectAgentHosts(params: {
	env: Readonly<Record<string, string | undefined>>
}): readonly string[] {
	const { env } = params
	return VENDOR_HOSTS.filter((host) =>
		host.processMarkers.some((name) => (env[name] ?? '') !== ''),
	).map((host) => host.agent)
}
