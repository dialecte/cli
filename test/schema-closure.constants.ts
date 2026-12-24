import { fileURLToPath } from 'node:url'

import type { JsonSchemas } from '../src/factory/json-schema/json-schema.types.ts'

/** A `$ref` to a sibling schema file: `"$ref": "<name>.schema.json"`, with or without a `#/...` pointer. */
export const SIBLING_REFERENCE = /"\$ref":\s*"([\w.-]+\.schema\.json)[#"]/gu

/** The repository root, where `src/` is. */
export const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** The closures read so far, by root: the sources do not change during a run. */
export const CLOSURES = new Map<string, JsonSchemas>()
