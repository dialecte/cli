/**
 * What both copies of the package at a base commit (tdd's, the type bench's) ask before they archive it.
 */
import { BASE_WITHOUT_PACKAGE_REFUSAL } from './base-copy.constants.ts'
import { probeGit } from './git.ts'
import { fillMessage } from './knowledge/standard/fill-message.ts'
import { readPackagePrefix } from './package-path.ts'

/**
 * Why there is nothing to copy when `commit` holds no file of the package at `root`; else undefined, also when git
 * cannot tell (an unknown commit): the archive then reports git's own words.
 */
export function absentPackageRefusalOf(params: {
	root: string
	commit: string
}): string | undefined {
	const { root, commit } = params
	// run from the package's folder, `ls-tree` lists what the commit holds there and nothing else
	const listed = probeGit({ root, args: ['ls-tree', '--name-only', commit] })
	if (!('yes' in listed) || listed.yes !== '') return undefined
	return fillMessage({
		template: BASE_WITHOUT_PACKAGE_REFUSAL,
		values: { commit, path: readPackagePrefix({ root }) || '.' },
	})
}
