/**
 * The `$ref` forms of the cli's schemas and what they name: `#/$defs/<name>` in the same file,
 * `<sibling>.schema.json` and `<sibling>.schema.json#/$defs/<name>` in a sibling given by its label.
 */
import { isRecord } from '../is-record.ts'
import { LOCAL_REF_PATTERN, SIBLING_REF_PATTERN } from './json-schema.constants.ts'

import type { RefTarget, RefTargetParams, SchemaNodeAt } from './json-schema.types.ts'

/** The node a `$ref` names, or why it names nothing (a form outside the three, a missing file or def). */
export function refTargetOf(params: RefTargetParams): RefTarget {
	const { reference, label, schemas } = params
	const local = LOCAL_REF_PATTERN.exec(reference)
	if (local !== null) return defTargetOf({ reference, label, name: local[1], schemas })
	const sibling = SIBLING_REF_PATTERN.exec(reference)
	if (sibling === null)
		return {
			found: false,
			cause: `$ref ${reference} is not #/$defs/<name>, <sibling>.schema.json or <sibling>.schema.json#/$defs/<name>`,
		}
	const [, file, name] = sibling
	const root = schemas[file]
	if (root === undefined)
		return { found: false, cause: `$ref ${reference} names no given schema ${file}` }
	if (name === undefined) return { found: true, at: { label: file, pointer: '', node: root } }
	return defTargetOf({ reference, label: file, name, schemas })
}

function defTargetOf(params: {
	reference: string
	label: string
	name: string
	schemas: RefTargetParams['schemas']
}): RefTarget {
	const { reference, label, name, schemas } = params
	const definitions = schemas[label]?.$defs
	const definition = isRecord(definitions) ? definitions[unescapedPointerToken(name)] : undefined
	if (!isRecord(definition))
		return { found: false, cause: `$ref ${reference} names no def ${name}` }
	return { found: true, at: { label, pointer: `/$defs/${name}`, node: definition } }
}

/** `node` placed below `at`: its pointer is `at`'s, extended by the escaped segments. */
export function childAt(params: {
	at: SchemaNodeAt
	segments: readonly (string | number)[]
	node: SchemaNodeAt['node']
}): SchemaNodeAt {
	const { at, segments, node } = params
	const suffix = segments
		.map(function escapedToken(segment) {
			return `/${escapedPointerToken(String(segment))}`
		})
		.join('')
	return { label: at.label, pointer: `${at.pointer}${suffix}`, node }
}

/** A JSON pointer token: `~` and `/` escaped. */
function escapedPointerToken(token: string): string {
	return token.replaceAll('~', '~0').replaceAll('/', '~1')
}

function unescapedPointerToken(token: string): string {
	return token.replaceAll('~1', '/').replaceAll('~0', '~')
}

/** A stable name for a node: its label and its pointer. */
export function nodeKeyOf(at: SchemaNodeAt): string {
	return `${at.label}#${at.pointer}`
}
