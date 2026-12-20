import { CLASS_SOURCES } from './config.constants.ts'

import type { ConfigKeySpec, ConfigSourceKind } from './config.types.ts'

/**
 * The layers that may set a key: its `sources` when it narrows its class, else every layer of the class;
 * `environment` stays only when the key names a variable.
 */
export function sourcesOf(spec: ConfigKeySpec): readonly ConfigSourceKind[] {
	const layers = spec.sources ?? CLASS_SOURCES[spec.layer]
	return spec.environment === undefined ? layers.filter((layer) => layer !== 'environment') : layers
}
