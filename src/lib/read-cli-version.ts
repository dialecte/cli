import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { findPackageFolder } from './find-package-folder.ts'

/**
 * The `version` of the nearest package.json above `startFolder`; by default this file's folder (dist/ in the bundle,
 * src/lib/ in the sources), so the cli's own version. Throws when no package.json is above it.
 *
 * @intent read the installed cli's version, read a package's version from the folder it runs in, report the version a program serves its lookups with
 */
export function readCliVersion(params: { startFolder?: string } = {}): string {
	const folder = findPackageFolder(params)
	const { version } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
	return version
}
