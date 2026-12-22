/**
 * The type modules of a set of schemas: one module per schema, a root type named after the file and one type per
 * def. Throws when two generated names of one module clash.
 *
 * The text is written in the repository's format (tabs, no semicolons, single quotes); a caller that writes it to
 * disk still runs the repository's formatter over it.
 */
import { isRecord } from '../is-record.ts'
import {
	IDENTIFIER_PATTERN,
	LOCAL_REF_PATTERN,
	NAME_WORD_SEPARATOR,
	OPEN_INDEX_SIGNATURE,
	SCHEMA_FILE_SUFFIX,
	SCHEMA_TYPE_TARGETS,
	SIBLING_REF_PATTERN,
	TYPE_PRECEDENCES,
} from './json-schema.constants.ts'

import type {
	GeneratedName,
	JsonSchema,
	SchemaTypeModule,
	SchemaTypeModuleParams,
	SchemaTypeModuleResult,
	SchemaTypeModulesParams,
	TypePrecedence,
	TypeText,
	TypeTextParams,
} from './json-schema.types.ts'

/** Every module of `schemas`, in basename order; throws `<basename>: <clash>` at the first generated-name clash. */
export function schemaTypeModulesOf(params: SchemaTypeModulesParams): SchemaTypeModule[] {
	const { schemas, target } = params
	return Object.keys(schemas)
		.sort()
		.map(function moduleOf(basename) {
			const result = schemaTypeModuleOf({ basename, schemas, target })
			if (!result.ok) throw new Error(`${basename}: ${result.clash}`)
			return result.module
		})
}

/** The module of one schema of `schemas`, or the clash of two of its names. */
export function schemaTypeModuleOf(params: SchemaTypeModuleParams): SchemaTypeModuleResult {
	const { basename, schemas, target } = params
	const root = schemas[basename] ?? {}
	const rootName = typeNameOf({ basename })
	const definitions = definitionsOf({ schema: root })
	const imported = importedNamesOf({ basename, schema: root })
	const clash = nameClashOf({
		names: [
			{ name: rootName, origin: 'the root' },
			...definitions.map(function definitionName([key]): GeneratedName {
				return { name: `${rootName}${pascalCaseOf({ text: key })}`, origin: `def "${key}"` }
			}),
			...imported,
		],
	})
	if (clash !== undefined) return { ok: false, clash }
	const form = SCHEMA_TYPE_TARGETS[target]
	const stem = stemOf({ basename })
	const declarations = [
		declarationOf({
			name: rootName,
			docs: rootDocsOf({ schema: root }),
			node: root,
			basename,
			rootName,
		}),
		...definitions.map(function definitionDeclaration([key, node]) {
			return declarationOf({
				name: `${rootName}${pascalCaseOf({ text: key })}`,
				docs: descriptionDocsOf({ node }),
				node,
				basename,
				rootName,
			})
		}),
	]
	const imports = importLinesOf({ names: imported, specifierSuffix: form.specifierSuffix })
	const parts = [
		form.header.replace('{basename}', basename),
		...(imports.length ? [imports.join('\n')] : []),
		declarations.join('\n\n'),
	]
	const file = `${stem}${form.fileSuffix}`
	return {
		ok: true,
		module: {
			path: form.folder ? `${form.folder}/${file}` : file,
			text: `${parts.join('\n\n')}\n`,
		},
	}
}

function stemOf(params: { basename: string }): string {
	const { basename } = params
	return basename.endsWith(SCHEMA_FILE_SUFFIX)
		? basename.slice(0, -SCHEMA_FILE_SUFFIX.length)
		: basename
}

/** `lane-item` and `laneItem` both give `LaneItem`: each word's first letter upper-cased, the separators dropped. */
function pascalCaseOf(params: { text: string }): string {
	return params.text
		.split(NAME_WORD_SEPARATOR)
		.map(function capitalized(word) {
			return `${word.charAt(0).toUpperCase()}${word.slice(1)}`
		})
		.join('')
}

/** The root type name of a schema file: the PascalCase of its stem. */
function typeNameOf(params: { basename: string }): string {
	return pascalCaseOf({ text: stemOf({ basename: params.basename }) })
}

/** The defs of a schema, in code-unit order of their keys. */
function definitionsOf(params: { schema: JsonSchema }): [string, unknown][] {
	const { $defs } = params.schema
	if (!isRecord($defs)) return []
	return Object.keys($defs)
		.sort()
		.map((key): [string, unknown] => [key, $defs[key]])
}

/** A def key as a `$ref` pointer token writes it: `~1` and `~0` read back as `/` and `~`. */
function definitionKeyOf(params: { token: string }): string {
	return params.token.replaceAll('~1', '/').replaceAll('~0', '~')
}

/** The type a `$ref` names, and where it comes from when it is a sibling's. */
function referencedNameOf(params: {
	reference: string
	basename: string
	rootName: string
}): GeneratedName {
	const { reference, basename, rootName } = params
	const local = LOCAL_REF_PATTERN.exec(reference)
	if (local !== null) {
		const key = definitionKeyOf({ token: local[1] })
		return { name: `${rootName}${pascalCaseOf({ text: key })}`, origin: `def "${key}"` }
	}
	const sibling = SIBLING_REF_PATTERN.exec(reference)
	if (sibling === null) return { name: 'unknown', origin: reference }
	const [, file, token] = sibling
	const siblingRoot = typeNameOf({ basename: file })
	const own = file === basename
	if (token === undefined)
		return own
			? { name: siblingRoot, origin: 'the root' }
			: { name: siblingRoot, origin: `the root of ${file}`, stem: stemOf({ basename: file }) }
	const key = definitionKeyOf({ token })
	const name = `${siblingRoot}${pascalCaseOf({ text: key })}`
	return own
		? { name, origin: `def "${key}"` }
		: { name, origin: `def "${key}" of ${file}`, stem: stemOf({ basename: file }) }
}

/** Every `$ref` below `node` (a list item of a `maxItems: 0` list is never written, so not read). */
function referencesOf(node: unknown): string[] {
	if (Array.isArray(node)) return node.flatMap(referencesOf)
	if (!isRecord(node)) return []
	return Object.entries(node).flatMap(function referencesBelow([key, value]) {
		if (key === '$ref') return typeof value === 'string' ? [value] : []
		if (key === 'enum' || key === 'const') return []
		if (key === 'items' && node.maxItems === 0) return []
		return referencesOf(value)
	})
}

/** The sibling names a module imports, once each, in the order the schema names them. */
function importedNamesOf(params: { basename: string; schema: JsonSchema }): GeneratedName[] {
	const { basename, schema } = params
	const rootName = typeNameOf({ basename })
	const names = referencesOf(schema)
		.map(function nameOf(reference) {
			return referencedNameOf({ reference, basename, rootName })
		})
		.filter(function isImported(name) {
			return name.stem !== undefined
		})
	return names.filter(function isFirst(name, index) {
		return (
			names.findIndex(function sameName(other) {
				return other.name === name.name && other.origin === name.origin
			}) === index
		)
	})
}

/** `<Name> names both <origin> and <origin>` for the first name two origins share; undefined when none does. */
function nameClashOf(params: { names: GeneratedName[] }): string | undefined {
	const { names } = params
	for (const [index, second] of names.entries()) {
		const first = names.slice(0, index).find(function sameName(name) {
			return name.name === second.name && name.origin !== second.origin
		})
		if (first !== undefined) return `${second.name} names both ${first.origin} and ${second.origin}`
	}
	return undefined
}

/** One `import type` line per sibling module, by stem, its names in code-unit order. */
function importLinesOf(params: { names: GeneratedName[]; specifierSuffix: string }): string[] {
	const { names, specifierSuffix } = params
	const stems = [...new Set(names.map((name) => name.stem ?? ''))].sort()
	return stems.map(function importLineOf(stem) {
		const imported = [
			...new Set(names.filter((name) => name.stem === stem).map((name) => name.name)),
		].sort()
		return `import type { ${imported.join(', ')} } from './${stem}${specifierSuffix}'`
	})
}

/** The root's comment: its title, its description, or both with an empty line between. */
function rootDocsOf(params: { schema: JsonSchema }): string[] {
	const { title, description } = params.schema
	const texts = [title, description].filter((text): text is string => typeof text === 'string')
	return texts.flatMap(function linesOf(text, index) {
		return [...(index > 0 ? [''] : []), ...text.split('\n')]
	})
}

function descriptionDocsOf(params: { node: unknown }): string[] {
	const { node } = params
	return isRecord(node) && typeof node.description === 'string' ? node.description.split('\n') : []
}

/** A JSDoc comment of `lines`: one line when it holds one line, a block otherwise; none for no line. */
function docLinesOf(params: { lines: string[]; indent: string }): string[] {
	const { lines, indent } = params
	const safe = lines.map((line) => line.replaceAll('*/', '*\\/'))
	if (!safe.length) return []
	if (safe.length === 1) return [`${indent}/** ${safe[0]} */`]
	return [
		`${indent}/**`,
		...safe.map((line) => (line ? `${indent} * ${line}` : `${indent} *`)),
		`${indent} */`,
	]
}

function declarationOf(params: {
	name: string
	docs: string[]
	node: unknown
	basename: string
	rootName: string
}): string {
	const { name, docs, node, basename, rootName } = params
	const type = typeTextOf({
		node,
		label: basename,
		rootName,
		depth: 0,
		inline: false,
		allOfPart: false,
	})
	return [...docLinesOf({ lines: docs, indent: '' }), `export type ${name} = ${type.text}`].join(
		'\n',
	)
}

/** `text` in parentheses when it binds weaker than `place` needs. */
function boundTextOf(params: { type: TypeText; place: TypePrecedence }): string {
	const { type, place } = params
	return TYPE_PRECEDENCES.indexOf(type.precedence) < TYPE_PRECEDENCES.indexOf(place)
		? `(${type.text})`
		: type.text
}

/** The literal type of a JSON value: a quoted string, a number, a boolean or null; `unknown` for anything else. */
function literalOf(value: unknown): string {
	if (typeof value === 'string')
		return `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('\n', '\\n')}'`
	if (typeof value === 'number' || typeof value === 'boolean' || value === null)
		return String(value)
	return 'unknown'
}

function unionOf(texts: string[]): TypeText {
	return { text: texts.join(' | '), precedence: texts.length > 1 ? 'union' : 'atom' }
}

/** The type of a schema node: a `$ref`'s name, a literal, a union, an intersection, or what its `type` says. */
function typeTextOf(params: TypeTextParams): TypeText {
	const { node, label, rootName } = params
	if (!isRecord(node)) return { text: 'unknown', precedence: 'atom' }
	if (typeof node.$ref === 'string')
		return {
			text: referencedNameOf({ reference: node.$ref, basename: label, rootName }).name,
			precedence: 'atom',
		}
	if ('const' in node) return { text: literalOf(node.const), precedence: 'atom' }
	if (Array.isArray(node.enum)) return unionOf(node.enum.map(literalOf))
	if (Array.isArray(node.oneOf))
		return unionOf(
			node.oneOf.map(function branchText(branch) {
				return typeTextOf({ ...params, node: branch, allOfPart: false }).text
			}),
		)
	if (Array.isArray(node.allOf)) {
		const parts = node.allOf.map(function partText(part) {
			const type = typeTextOf({ ...params, node: part, allOfPart: true })
			return boundTextOf({ type, place: 'intersection' })
		})
		return { text: parts.join(' & '), precedence: parts.length > 1 ? 'intersection' : 'atom' }
	}
	const { type } = node
	if (Array.isArray(type)) {
		const texts = type.map(function namedText(name) {
			return namedTypeTextOf({ ...params, node, name }).text
		})
		return unionOf([...new Set(texts)])
	}
	if (typeof type === 'string') return namedTypeTextOf({ ...params, node, name: type })
	if ('properties' in node || 'required' in node || 'additionalProperties' in node)
		return objectTextOf({ ...params, node })
	return { text: 'unknown', precedence: 'atom' }
}

/** The type of a node whose `type` names `name`. */
function namedTypeTextOf(params: TypeTextParams & { node: JsonSchema; name: unknown }): TypeText {
	const { name } = params
	if (name === 'string' || name === 'boolean' || name === 'null')
		return { text: name, precedence: 'atom' }
	if (name === 'number' || name === 'integer') return { text: 'number', precedence: 'atom' }
	if (name === 'object') return objectTextOf(params)
	if (name === 'array') return arrayTextOf(params)
	return { text: 'unknown', precedence: 'atom' }
}

/** `readonly T[]`, `readonly []` for a list that holds nothing; a list item writes its objects on one line. */
function arrayTextOf(params: TypeTextParams & { node: JsonSchema }): TypeText {
	const { node } = params
	if (node.maxItems === 0) return { text: 'readonly []', precedence: 'atom' }
	const item = isRecord(node.items)
		? typeTextOf({ ...params, node: node.items, inline: true, allOfPart: false })
		: { text: 'unknown', precedence: 'atom' as const }
	return {
		text: `readonly ${boundTextOf({ type: item, place: 'atom' })}[]`,
		precedence: 'operator',
	}
}

/**
 * An object: its properties in schema order (`name?` when not required), then the required names with no
 * property as `unknown`, then the index signature when it is open and not an `allOf` part. A schema
 * `additionalProperties` with no property is a typed map.
 */
function objectTextOf(params: TypeTextParams & { node: JsonSchema }): TypeText {
	const { node, depth, inline, allOfPart } = params
	const { additionalProperties } = node
	const properties = isRecord(node.properties) ? Object.entries(node.properties) : []
	const required = Array.isArray(node.required)
		? node.required.filter((name): name is string => typeof name === 'string')
		: []
	if (isRecord(additionalProperties) && !properties.length) {
		const value = typeTextOf({ ...params, node: additionalProperties, allOfPart: false })
		return { text: `{ readonly [key: string]: ${value.text} }`, precedence: 'atom' }
	}
	const members = [
		...properties.map(function propertyMember([name, property]) {
			const value = typeTextOf({ ...params, node: property, depth: depth + 1, allOfPart: false })
			const optional = required.includes(name) ? '' : '?'
			return {
				docs: descriptionDocsOf({ node: property }),
				line: `${keyOf(name)}${optional}: ${value.text}`,
			}
		}),
		...required
			.filter((name) => !properties.some(([property]) => property === name))
			.map((name) => ({ docs: [], line: `${keyOf(name)}: unknown` })),
		...(additionalProperties === false || allOfPart
			? []
			: [{ docs: [], line: OPEN_INDEX_SIGNATURE }]),
	]
	if (!members.length)
		return { text: allOfPart ? 'unknown' : 'Record<string, never>', precedence: 'atom' }
	if (inline) {
		const texts = members.map(function inlineMember(member) {
			return [...docLinesOf({ lines: member.docs, indent: '' }), member.line].join(' ')
		})
		return { text: `{ ${texts.join('; ')} }`, precedence: 'atom' }
	}
	const indent = '\t'.repeat(depth + 1)
	const lines = members.flatMap(function blockMember(member) {
		return [...docLinesOf({ lines: member.docs, indent }), `${indent}${member.line}`]
	})
	return { text: ['{', ...lines, `${'\t'.repeat(depth)}}`].join('\n'), precedence: 'atom' }
}

function keyOf(name: string): string {
	return IDENTIFIER_PATTERN.test(name) ? name : literalOf(name)
}
