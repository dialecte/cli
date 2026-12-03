/**
 * The base the base-aware rules judge a change against, one reader for `dialecte rules` and the card's quality
 * standing: never a silent skip. Outside a lot, the gate's base in a scoped step, else the merge-base with the
 * upstream base branch (HEAD's own commit included); no base found is a refusal naming why and the fix.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { ORIGIN_BRANCH_REF_PREFIX } from '../gate/gate-base.constants.ts'
import { baseBranchMergeBaseOf, findBaseBranchRef, readEmptyTree } from '../gate/gate-base.ts'
import { isInWorkTree, readCommitOrNone, readHeadOrNone, tryReadGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { storeLotOf } from '../rules-base.ts'
import { RULES_BASE_LINE_PREFIX } from '../rules/lot-base.constants.ts'
import { QUALITY_BASE_REFUSAL, QUALITY_LINES } from './quality.constants.ts'

import type { RulesBaseSource } from '../rules-base.types.ts'
import type { QualityBaseAnswer, UpstreamBase } from './quality.types.ts'

// dialecte-allow duplicate-read: the base-aware rules' own base; it reuses findBaseBranchRef and the order, and differs from the gate's and the softening base on purpose
/**
 * The quality base of the package at `root`, the first step that answers:
 * 1. no `package.json`: no base-aware part, no line;
 * 2. `noBase` (`--no-base`): none, said; 3. `flag` (`--base`, resolved): it;
 * 4. no git work tree, 5. no commit yet: none, said;
 * 6. in a store lot's worktree: the order's lot base, else a refusal naming the lot;
 * 7. outside a lot, the upstream base branch read once (`readUpstreamBase`);
 * 8. a scoped step's `handed` base that is no empty tree: it, `base-branch` when it is the upstream merge-base, else
 *    `gate`; naming no commit is a refusal;
 * 9. the upstream merge-base, HEAD's own commit included; none is a refusal.
 */
export function resolveQualityBase(params: {
	root: string
	/** The order every caller shares (`resolveRulesBaseSource`), read once per run. */
	order: RulesBaseSource | { failure: string } | undefined
	flag?: string
	noBase?: boolean
	/** The gate's base handed a scoped step (`DIALECTE_GATE_BASE`), as given. */
	handed?: string
	scoped: boolean
}): QualityBaseAnswer {
	const { root, order, scoped } = params
	if (!existsSync(join(root, PACKAGE_MANIFEST_FILE))) return {}
	if (params.noBase) return { line: QUALITY_LINES.noBaseFlag }
	if (params.flag !== undefined) return { base: { commit: params.flag, source: 'flag' } }
	if (!isInWorkTree(root)) return { line: QUALITY_LINES.noRepository }
	if (readHeadOrNone(root) === undefined) return { line: QUALITY_LINES.noCommit }
	const lot = storeLotOf({ root })
	if (lot !== undefined) return lotBaseOf({ lot: lot.name, order, scoped })
	const upstream = readUpstreamBase({ root })
	const fix = scoped ? QUALITY_BASE_REFUSAL.fix.step : QUALITY_BASE_REFUSAL.fix.bare
	if (scoped && params.handed && params.handed !== readEmptyTree(root)) {
		const commit = readCommitOrNone({ root, ref: params.handed })
		if (commit === undefined)
			return refusalOf({
				why: fillMessage({
					template: QUALITY_BASE_REFUSAL.why.gateBase,
					values: { base: params.handed },
				}),
				fix,
			})
		const atUpstream = 'mergeBase' in upstream && upstream.mergeBase === commit
		return { base: { commit, source: atUpstream ? 'base-branch' : 'gate' } }
	}
	if ('refusal' in upstream) return refusalOf({ why: upstream.refusal, fix })
	if (upstream.mergeBase !== undefined)
		return { base: { commit: upstream.mergeBase, source: 'base-branch' } }
	const values = { ref: upstream.ref }
	return upstream.shallow
		? refusalOf({
				why: fillMessage({ template: QUALITY_BASE_REFUSAL.why.shallow, values }),
				fix: QUALITY_BASE_REFUSAL.fix.shallow,
			})
		: refusalOf({ why: fillMessage({ template: QUALITY_BASE_REFUSAL.why.unrelated, values }), fix })
}

/**
 * The upstream base branch of the repository at `root`, read once: the branch `findBaseBranchRef` infers, read at
 * origin's copy when there is one (commits not pushed yet are the change), else at the ref it found; HEAD's merge-base
 * with it, and whether the history is shallow when there is none; or `findBaseBranchRef`'s refusal.
 */
export function readUpstreamBase(params: { root: string }): UpstreamBase {
	const { root } = params
	const found = findBaseBranchRef({ root, packageJson: readPackageJson(root) })
	if ('refusal' in found) return { refusal: found.refusal }
	const origin = `${ORIGIN_BRANCH_REF_PREFIX}${found.branch}`
	const ref = readCommitOrNone({ root, ref: origin }) === undefined ? found.ref : origin
	const mergeBase = baseBranchMergeBaseOf({ root, head: 'HEAD', ref })
	if (mergeBase !== undefined) return { branch: found.branch, ref, mergeBase }
	const shallow =
		tryReadGit({ root, args: ['rev-parse', '--is-shallow-repository'] })?.trim() === 'true'
	return { branch: found.branch, ref, ...(shallow && { shallow }) }
}

/** The quality base of a store lot's worktree: the order's lot base, else a refusal naming the lot and why. */
function lotBaseOf(params: {
	lot: string
	order: RulesBaseSource | { failure: string } | undefined
	scoped: boolean
}): QualityBaseAnswer {
	const { lot, order } = params
	if (order !== undefined && !('failure' in order) && order.source === 'lot')
		return { base: { commit: order.commit, source: 'lot' } }
	const fix = params.scoped ? QUALITY_BASE_REFUSAL.fix.lotStep : QUALITY_BASE_REFUSAL.fix.lot
	if (order !== undefined && 'failure' in order)
		return refusalOf({
			why: fillMessage({
				template: QUALITY_BASE_REFUSAL.why.lot,
				values: { lot, failure: order.failure },
			}),
			fix,
		})
	const why =
		order?.source === 'release-tag'
			? fillMessage({
					template: QUALITY_BASE_REFUSAL.why.releaseTag,
					values: { lot, tag: order.tag },
				})
			: fillMessage({ template: QUALITY_BASE_REFUSAL.why.noLotBase, values: { lot } })
	return refusalOf({ why, fix })
}

/** The refusal line of a run with no base for its base-aware rules: `why`, then `fix`, after the rules prefix. */
function refusalOf(params: { why: string; fix: string }): { refusal: string } {
	return {
		refusal: `${RULES_BASE_LINE_PREFIX}${fillMessage({ template: QUALITY_BASE_REFUSAL.line, values: params })}`,
	}
}
