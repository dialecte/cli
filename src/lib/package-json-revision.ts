/** The package.json version a git revision holds, apart from package-json.ts so the read-only commands never reach git. */
import { readFilesAtRevision } from './git.ts'
import { PACKAGE_MANIFEST_FILE } from './package-json.constants.ts'
import { versionOfText } from './package-json.ts'

import type { VersionRead } from './package-json.types.ts'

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
