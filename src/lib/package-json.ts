import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { readStepSource } from './gate/step-source.ts'
import { fillMessage } from './knowledge/standard/fill-message.ts'
import {
	DECLARING_FIELDS,
	MANIFEST_FIELD_SHAPES,
	MANIFEST_PROBLEMS,
	MANIFEST_TEXTS,
	NO_MANIFEST,
	PACKAGE_MANIFEST_FILE,
} from './package-json.constants.ts'

import type {
	DeclaredSpec,
	ManifestFieldShape,
	ManifestProblem,
	ManifestRead,
	ManifestText,
	ManifestUnread,
	PackageJson,
	VersionRead,
} from './package-json.types.ts'

/**
 * The package.json at `root`, or why it cannot be read; without one, the empty manifest with `origin: 'none'`. A file
 * the system refuses to read throws: that is no shape of the file.
 *
 * @intent read a repository's package.json, a failed read never taken for an empty one
 * @internal
 */
export function readManifest(params: { root: string }): ManifestRead {
	const path = join(params.root, PACKAGE_MANIFEST_FILE)
	if (!existsSync(path)) return { manifest: NO_MANIFEST, origin: 'none' }
	const read = manifestOfText({ text: readFileSync(path, 'utf8'), path })
	return 'unread' in read ? read : { ...read, origin: 'package.json' }
}

/**
 * The manifest a package.json text holds, or why it cannot be read; `path` is how the sentence names the file
 * (`<revision>:package.json` for a commit's or a tree's).
 *
 * @intent read the package.json a commit or a tree holds, by the rule of the working file
 * @internal
 */
export function manifestOfText(params: { text: string; path: string }): ManifestText {
	const { path } = params
	let value: unknown
	try {
		value = JSON.parse(params.text)
	} catch {
		return { unread: unreadOf({ path, problem: { kind: 'unparsable' } }) }
	}
	if (!isObject(value)) return { unread: unreadOf({ path, problem: { kind: 'not-an-object' } }) }
	const wrong = MANIFEST_FIELD_SHAPES.find((field) => !holdsShape({ manifest: value, field }))
	if (wrong === undefined) return { manifest: value as PackageJson }
	const problem = { kind: 'wrong-field', field: wrong.path.join('.'), shape: wrong.shape } as const
	return { unread: unreadOf({ path, problem }) }
}

/**
 * The refusal of an unread package.json as a plain printer says it: its sentence, then the route. A template with a
 * route of its own takes `unread.text`.
 *
 * @intent say why a package.json cannot be read, and what to do
 * @internal
 */
export function manifestRefusalOf(params: { unread: ManifestUnread }): string {
	return `${params.unread.text}${MANIFEST_TEXTS.route}`
}

/** An unread manifest at `path`, with the cli's sentence for it. */
function unreadOf(params: { path: string; problem: ManifestProblem }): ManifestUnread {
	const { path, problem } = params
	const text = fillMessage({
		template: MANIFEST_TEXTS.unread,
		values: { path, problem: problemWordsOf(problem) },
	})
	return { path, problem, text }
}

/** A problem in words. */
function problemWordsOf(problem: ManifestProblem): string {
	if (problem.kind === 'unparsable') return MANIFEST_PROBLEMS.unparsable
	if (problem.kind === 'not-an-object') return MANIFEST_PROBLEMS.notAnObject
	return fillMessage({
		template: MANIFEST_PROBLEMS.wrongField,
		values: { field: problem.field, shape: problem.shape },
	})
}

/** Whether a checked field is absent or of its shape. */
function holdsShape(params: {
	manifest: Record<string, unknown>
	field: ManifestFieldShape
}): boolean {
	const value = params.field.path.reduce<unknown>(
		(parent, key) => (isObject(parent) ? parent[key] : undefined),
		params.manifest,
	)
	if (value === undefined) return true
	if (params.field.check === 'text') return typeof value === 'string'
	if (params.field.check === 'object') return isObject(value)
	return Array.isArray(value) && value.every((entry) => typeof entry === 'string')
}

/** A plain object (no list, no null). */
function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The package.json at `root`; without one, what the gate's step source puts together (`readStepSource`), an empty
 * object when there is nothing to run. Throws the manifest refusal for one that cannot be read. PKG-Rb deletes it: a
 * caller then reads `readManifest` and answers the refusal through its own channel.
 */
export function readPackageJson(root: string): PackageJson {
	const read = readManifest({ root })
	if ('unread' in read) throw new Error(manifestRefusalOf(read))
	if (read.origin === 'package.json') return read.manifest
	const source = readStepSource(root)
	return 'refusal' in source ? NO_MANIFEST : source.packageJson
}

/**
 * The spec a manifest declares for `name` and the field it sits in, read in the order dependencies,
 * devDependencies, optionalDependencies, peerDependencies; a field whose entry is no string (null, a number) is passed
 * over; undefined when no field holds a string for it.
 */
export function declaredSpecOf(params: {
	manifest: PackageJson
	name: string
}): DeclaredSpec | undefined {
	const field = DECLARING_FIELDS.find(
		(candidate) => typeof params.manifest[candidate]?.[params.name] === 'string',
	)
	const spec: unknown = field === undefined ? undefined : params.manifest[field]?.[params.name]
	return field === undefined || typeof spec !== 'string' ? undefined : { field, spec }
}

/**
 * The package.json a text holds; undefined when it does not parse (never guessed empty).
 *
 * @intent read a package.json another commit holds
 * @internal
 */
export function packageJsonOfText(text: string): PackageJson | undefined {
	try {
		return JSON.parse(text) as PackageJson
	} catch {
		return undefined
	}
}

/**
 * A package.json's version: absent (no text or no version field), or unreadable (it does not parse, the parse gives
 * no object, or the field is no string).
 *
 * @intent read the version a package.json text says, telling a missing one from one that cannot be read
 * @internal
 */
export function versionOfText(params: { text: string | undefined }): VersionRead {
	if (params.text === undefined) return { absent: true }
	const parsed: unknown = packageJsonOfText(params.text)
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
		return { unreadable: true }
	if (!('version' in parsed)) return { absent: true }
	return typeof parsed.version === 'string' ? { version: parsed.version } : { unreadable: true }
}

/**
 * Whether two reads give the same version: compares `'version' in read ? read.version : undefined`.
 *
 * @intent tell whether a version changed between two reads, an absent and an unreadable one alike
 * @internal
 */
export function versionReadsEqual(params: { left: VersionRead; right: VersionRead }): boolean {
	return versionStringOf(params.left) === versionStringOf(params.right)
}

/** The version a read gives; undefined when it gives none. */
function versionStringOf(read: VersionRead): string | undefined {
	return 'version' in read ? read.version : undefined
}
