/** The schemas a test checks against: one schema file and every sibling its `$ref`s reach, read from the sources. */
import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'

import { schemaSourceFilesOf } from '../src/lib/release/shipped-schemas.ts'
import { CLOSURES, ROOT, SIBLING_REFERENCE } from './schema-closure.constants.ts'

import type { JsonSchemas } from '../src/factory/json-schema/json-schema.types.ts'

/**
 * The schema `root` and each sibling its `$ref`s reach (by basename, found anywhere under `src/`), keyed by basename.
 * A file that does not exist is left out, so the checker sees a missing schema, not a thrown read.
 */
export function schemasOf(params: { root: string }): JsonSchemas {
	const cached = CLOSURES.get(params.root)
	if (cached !== undefined) return cached
	const closure = closureOf(params)
	CLOSURES.set(params.root, closure)
	return closure
}

function closureOf(params: { root: string }): JsonSchemas {
	const files = new Map(
		schemaSourceFilesOf({ root: ROOT }).map(function entryOf(file) {
			return [basename(file), file] as const
		}),
	)
	const found: Record<string, Record<string, unknown>> = {}
	const pending = [params.root]
	for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
		if (name in found) continue
		const file = files.get(name)
		if (file === undefined || !existsSync(file)) continue
		const text = readFileSync(file, 'utf8')
		found[name] = JSON.parse(text) as Record<string, unknown>
		for (const match of text.matchAll(SIBLING_REFERENCE)) pending.push(match[1])
	}
	return found
}
