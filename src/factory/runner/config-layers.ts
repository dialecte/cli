import { BASE_LAYER_KEYS, PACK_LAYER_KEYS } from './config-layers.constants.ts'
import { refusalOf } from './refusal.ts'

import type { AssembledSessionConfig, BaseLayer, PackLayer } from './config-layers.types.ts'
import type { RunnerRefusal } from './runner.types.ts'
import type { McpServerSpec } from './session-options.types.ts'

/** Fold a base and packs in order: add or tighten only (deny wins, a pack never widens). */
export function assembleSessionConfig(params: {
	base: BaseLayer
	packs: readonly PackLayer[]
}): AssembledSessionConfig | RunnerRefusal {
	const { base, packs } = params

	const unknownKey =
		unknownKeyOf({ layer: base, allowed: BASE_LAYER_KEYS }) ??
		packs
			.map(function packKey(pack) {
				return unknownKeyOf({ layer: pack, allowed: PACK_LAYER_KEYS })
			})
			.find(isDefined)
	if (unknownKey !== undefined) return refusalOf({ refusal: 'unknown-key', detail: unknownKey })

	const layers = [base, ...packs]
	const mcpServers = layers.flatMap(function serversOf(layer) {
		return layer.mcpServers ?? []
	})
	const repeated = repeatedServerName({ servers: mcpServers })
	if (repeated !== undefined) return refusalOf({ refusal: 'layer-conflict', detail: repeated })

	const deny = unique({
		items: layers.flatMap(function denyOf(layer) {
			return layer.deny ?? []
		}),
	})
	const allow = unique({
		items: layers.flatMap(function allowOf(layer) {
			return layer.allow ?? []
		}),
	}).filter(function isNotDenied(tool) {
		return !deny.includes(tool)
	})

	return {
		config: {
			access: base.access,
			writeRoots: base.writeRoots,
			sandbox: base.sandbox,
			mcpServers,
			allow,
			deny,
		},
		packSet: packs.map(function packRef(pack) {
			return `${pack.name}@${pack.version}`
		}),
	}
}

/** The first key of a layer outside the allowed ones. */
function unknownKeyOf(params: { layer: object; allowed: readonly string[] }): string | undefined {
	return Object.keys(params.layer).find(function isUnlisted(key) {
		return !params.allowed.includes(key)
	})
}

/** The first server name met twice. */
function repeatedServerName(params: { servers: readonly McpServerSpec[] }): string | undefined {
	const seen = new Set<string>()
	for (const { name } of params.servers) {
		if (seen.has(name)) return name
		seen.add(name)
	}
	return undefined
}

function unique(params: { items: readonly string[] }): string[] {
	return [...new Set(params.items)]
}

function isDefined<Value>(value: Value | undefined): value is Value {
	return value !== undefined
}
