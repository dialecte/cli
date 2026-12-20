/** The keys a base layer may carry. */
export const BASE_LAYER_KEYS = [
	'access',
	'writeRoots',
	'sandbox',
	'mcpServers',
	'allow',
	'deny',
] as const

/** The keys a pack layer may carry: it adds, it never sets roots, sandbox, access, mode, model or effort. */
export const PACK_LAYER_KEYS = ['name', 'version', 'mcpServers', 'allow', 'deny'] as const
