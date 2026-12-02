import { readStepSource } from './gate/step-source.ts'
import { readFilesAtRevision } from './git.ts'
import { DECLARING_FIELDS, PACKAGE_MANIFEST_FILE } from './package-json.constants.ts'

import type { DeclaredSpec, PackageJson, VersionRead } from './package-json.types.ts'

/**
 * The package.json at `root`; without one, what the gate's step source puts together (`readStepSource`: the root
 * dialecte.json and the steps the repository's files tell), so every gate reader sees the same steps; an empty
 * object when there is nothing to run.
 */
export function readPackageJson(root: string): PackageJson {
	const source = readStepSource(root)
	return 'refusal' in source ? {} : source.packageJson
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
 * The version (as `versionOfText` reads it) of the package.json a revision (a commit or a tree) holds for the package
 * at `root`; a git failure reads as no file.
 *
 * @intent read the version a commit or a tree gives the package
 * @internal
 */
export function versionAtRevision(params: { root: string; revision: string }): VersionRead {
	const text = readFilesAtRevision({
		root: params.root,
		revision: params.revision,
		files: [PACKAGE_MANIFEST_FILE],
	}).get(PACKAGE_MANIFEST_FILE)
	return versionOfText({ text })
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
