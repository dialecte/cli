/** The flags `lot prime` takes, without the dashes. */
export const PRIME_FLAGS: readonly string[] = ['json']

/** Why `lot prime` is a usage error: `{extra}` the words beyond the id. */
export const PRIME_USAGE_REASONS = {
	noId: 'lot prime takes one id: none given',
	extra: 'lot prime takes one id, not also {extra}',
} as const
