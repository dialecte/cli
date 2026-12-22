/** The schemas the build ships beside the bundle: every `src/**\/*.schema.json`, copied to `<outDir>/schemas/`. */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'

import {
	GENERATED_FOLDER,
	SCHEMA_FILE_SUFFIX,
} from '../../factory/json-schema/json-schema.constants.ts'
import { schemaTypeModulesOf } from '../../factory/json-schema/schema-types.ts'
import {
	SCHEMA_SOURCE_FOLDER,
	SHIPPED_SCHEMA_CLASH,
	SHIPPED_SCHEMAS_FOLDER,
} from './release.constants.ts'

import type { JsonSchema } from '../../factory/json-schema/json-schema.types.ts'
import type { SchemaClash } from './release.types.ts'

/** The order of two schema files: by basename, the name each is shipped under. */
function byBasename(left: string, right: string): number {
	const [leftName, rightName] = [basename(left), basename(right)]
	if (leftName === rightName) return 0
	return leftName < rightName ? -1 : 1
}

/**
 * Every `src/**\/*.schema.json` under `root`, absolute paths, sorted by basename; two with one basename are
 * refused, naming both (they would be shipped as one file).
 */
export function shippedSchemaFilesOf(params: { root: string }): string[] {
	const files = schemaSourceFilesOf(params)
	const [clash] = schemaClashesOf({ root: params.root, files })
	if (clash !== undefined) throw new Error(clash.text)
	return files
}

/** Every `src/**\/*.schema.json` under `root`, absolute paths, sorted by basename, clashes included. */
export function schemaSourceFilesOf(params: { root: string }): string[] {
	const { root } = params
	return schemaFilesUnder({
		folder: join(root, SCHEMA_SOURCE_FOLDER),
		skipped: join(root, GENERATED_FOLDER),
	}).sort(byBasename)
}

/**
 * Every entry named `*.schema.json` under `folder`, a folder so named included (its read is the caller's fault to
 * report), descending into each folder but `skipped`: the generated modules' folder never holds a schema, and its
 * read faults are the schema check's to report, not a crash of the listing. A link is listed, never followed.
 */
function schemaFilesUnder(params: { folder: string; skipped: string }): string[] {
	const { folder, skipped } = params
	return readdirSync(folder, { withFileTypes: true }).flatMap(function schemaFilesAt(entry) {
		const path = join(folder, entry.name)
		const own = entry.name.endsWith(SCHEMA_FILE_SUFFIX) ? [path] : []
		const below =
			entry.isDirectory() && path !== skipped ? schemaFilesUnder({ folder: path, skipped }) : []
		return [...own, ...below]
	})
}

/** Each pair of `files` (sorted by basename) that shares one basename: both paths under `root`, and the refusal. */
export function schemaClashesOf(params: { root: string; files: string[] }): SchemaClash[] {
	const { root, files } = params
	return files.slice(1).flatMap(function clashOf(second, index) {
		const first = files[index]
		if (basename(first) !== basename(second)) return []
		const [left, right] = [first, second].map((file) => rootRelativeOf({ root, file })).sort()
		const text = SHIPPED_SCHEMA_CLASH.replace('{first}', left).replace('{second}', right)
		return [{ first: left, second: right, text }]
	})
}

/** A path under `root` with `/` separators, on every platform. */
export function rootRelativeOf(params: { root: string; file: string }): string {
	return relative(params.root, params.file).split(sep).join('/')
}

/** Copies each shipped schema of `root` to `<outDir>/schemas/<basename>` (the folders made). */
export function copyShippedSchemas(params: { root: string; outDir: string }): void {
	const target = join(params.outDir, SHIPPED_SCHEMAS_FOLDER)
	mkdirSync(target, { recursive: true })
	for (const file of shippedSchemaFilesOf({ root: params.root }))
		copyFileSync(file, join(target, basename(file)))
}

/**
 * Writes the declaration module of each shipped schema of `root` to `<outDir>/schemas/<stem>.schema.d.ts`, beside its
 * JSON: the types a consumer imports through `@dialecte/cli/schemas/<stem>.schema`, generated from the same schemas.
 */
export function writeShippedSchemaDeclarations(params: { root: string; outDir: string }): void {
	const target = join(params.outDir, SHIPPED_SCHEMAS_FOLDER)
	mkdirSync(target, { recursive: true })
	const schemas = Object.fromEntries(
		shippedSchemaFilesOf({ root: params.root }).map(function entryOf(file): [string, JsonSchema] {
			const schema: JsonSchema = JSON.parse(readFileSync(file, 'utf8'))
			return [basename(file), schema]
		}),
	)
	for (const module of schemaTypeModulesOf({ schemas, target: 'declaration' }))
		writeFileSync(join(target, module.path), module.text)
}
