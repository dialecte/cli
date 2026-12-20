import { isMapping } from './config-checks.ts'

import type { ConfigPathValue } from './config.types.ts'

/** The value at `path` inside `value` (each step a mapping holding the next key). */
export function valueAtPath(params: { value: unknown; path: readonly string[] }): ConfigPathValue {
	let current = params.value
	for (const key of params.path) {
		if (!isMapping(current) || !Object.hasOwn(current, key)) return { found: false }
		current = current[key]
	}
	return { found: true, value: current }
}
