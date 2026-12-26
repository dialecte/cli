/** The commits that may hold a throwaway's versions: what its proof is read against. */
import { ORIGIN_BRANCH_REF_PREFIX } from '../gate/gate-base.constants.ts'

import type { isContainedIn } from '../landing/contained.ts'

/**
 * The lot's branch, its landed tip, the tip its deleted branch had and the base, each only when known. The deleted tip
 * joins only when the branch it landed on holds its work, read on origin for a landed lot (a local base branch may keep
 * what origin lost), else in the base: unlanded work never proves a throwaway away.
 */
export function throwawayHoldersOf(params: {
	root: string
	branch: string | undefined
	landedTip: string | undefined
	deletedBranchTip: string | undefined
	/** The branch the lot's landed fact names; undefined for a lot with none. */
	landedBase: string | undefined
	baseRef: string | undefined
	contained: typeof isContainedIn
}): string[] {
	const { root, branch, landedTip, deletedBranchTip, landedBase, baseRef, contained } = params
	const landedOnRef =
		landedBase === undefined ? baseRef : `${ORIGIN_BRANCH_REF_PREFIX}${landedBase}`
	const deletedTipLanded =
		deletedBranchTip !== undefined &&
		landedOnRef !== undefined &&
		contained({ root, baseRef: landedOnRef, commit: deletedBranchTip })
	return [
		...(branch === undefined ? [] : [`refs/heads/${branch}`]),
		...(landedTip === undefined ? [] : [landedTip]),
		...(deletedTipLanded ? [deletedBranchTip] : []),
		...(baseRef === undefined ? [] : [baseRef]),
	]
}
