/** Whether a folder is another checkout of the running cli's own repository: a git fact, never a package name. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { onDiskPathOf } from '../file-system.ts'
import { mainCheckoutAt } from '../git.ts'

/**
 * True when `root` and `runningPackage` are two work tree tops of the running cli's repository. A running package
 * without its own `.git` (an installed copy) is false before any git process runs.
 * Needs git's repository variables (`GIT_DIR`...) cleared, as `cli.ts` does: set, git would answer for another one.
 */
export function isSiblingCheckout(params: { root: string; runningPackage: string }): boolean {
	const { root, runningPackage } = params
	if (!existsSync(join(runningPackage, '.git'))) return false
	if (onDiskPathOf(root) === onDiskPathOf(runningPackage)) return false
	const main = mainCheckoutAt({ folder: runningPackage, topLevelOnly: true })
	return main !== undefined && mainCheckoutAt({ folder: root, topLevelOnly: true }) === main
}
