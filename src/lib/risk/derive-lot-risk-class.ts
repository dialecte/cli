import { mkdirSync } from 'node:fs'

import { compareApiIndexes } from '../api/api-index-diff.ts'
import { readBaseSnapshot } from '../design/declared-sources.ts'
import { firstLineOf } from '../error-reason.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { readIdentity } from '../store/identity.ts'
import { lotTreeOf } from '../store/lot-tree.ts'
import { fallbackLotBaseOf } from '../tdd/lot-fallback-base.ts'
import { resolveTddBase } from '../tdd/tdd-base.ts'
import { readBaseDeclaredHigh } from './base-declared-high.ts'
import { deriveRiskClass } from './derive-risk-class.ts'
import { heldDeclaredHighOf } from './held-declared-high.ts'
import { readRiskDiff } from './read-risk-diff.ts'
import { appendRiskLine } from './risk-records.ts'
import {
	RISK_HEAD_BASE,
	RISK_NO_BASE_BRANCH,
	RISK_NO_BASE_REASON,
	RISK_NOT_DERIVED_LINE,
	RISK_SCHEMA,
} from './risk.constants.ts'

/**
 * The risk class of a lot derived now from its work tree (D5): the identity's worktree against its lot base for a
 * store lot, else the work tree of `cwd` against `HEAD`. The declared list is the set the lot is held to
 * (`heldDeclaredHighOf`): the base's, the main checkout's, the worktree's and the lot's base snapshot
 * `dialecte.risk.high` (33L1 D30): a diff that drops a glob still counts it, and so does a main that dropped it
 * since the cut.
 */
import type { RiskLineDerivedLine } from '../../factory/json-schema/generated/risk-line.schema.generated.ts'
import type { LotRiskRecord, RiskDerivation } from './risk.types.ts'

/**
 * The class of the lot of `folder` derived now with its reasons; undefined when there is no work tree to read (the
 * identity's worktree gone, or `cwd` in no work tree): never a guess. Throws the unread line when git cannot read the
 * base's `package.json`.
 */
export function deriveLotRiskClass(params: {
	folder: string
	cwd: string
}): RiskDerivation | undefined {
	const source = derivationSourceOf(params)
	if (source === undefined) return undefined
	const { root, base } = source
	const baseDeclared = readBaseDeclaredHigh({ root, base })
	if ('unread' in baseDeclared) throw new Error(baseDeclared.unread.text)
	return deriveRiskClass({
		declaredHigh: heldDeclaredHighOf({
			base: baseDeclared,
			checkouts: checkoutsOf({ folder: params.folder, root }),
			snapshot: readBaseSnapshot({ lotFolder: params.folder }),
		}),
		files: readRiskDiff({ root, base }),
		apiChange: compareApiIndexes({ root, base }),
	})
}

/**
 * The class of the lot of `folder` derived now, appended to `<folder>/risk.jsonl` as a `derived` line made `from` the
 * command that derived it, at `now` (33L1 D7, D10); nothing appended when there is no work tree to read, nor when the
 * derivation cannot run, which gives its warning line instead (D26).
 */
export function appendLotRiskClass(params: {
	folder: string
	cwd: string
	now: Date
	from: RiskLineDerivedLine['from']
}): LotRiskRecord {
	const derived = tryDeriveLotRiskClass({ folder: params.folder, cwd: params.cwd })
	const { derivation } = derived
	if (derivation === undefined) return derived
	appendDerivedRiskLine({ folder: params.folder, derivation, now: params.now, from: params.from })
	return { derivation }
}

/**
 * Appends a derivation made earlier to `<folder>/risk.jsonl` as a `derived` line made `from` the command that derived
 * it, at `now` (the snapshot derives first and appends only when it goes ahead, 33L1 D30).
 */
export function appendDerivedRiskLine(params: {
	folder: string
	derivation: RiskDerivation
	now: Date
	from: RiskLineDerivedLine['from']
}): void {
	mkdirSync(params.folder, { recursive: true })
	appendRiskLine({
		folder: params.folder,
		line: {
			schema: RISK_SCHEMA,
			kind: 'derived',
			at: params.now.toISOString(),
			class: params.derivation.class,
			reasons: params.derivation.reasons,
			from: params.from,
		},
	})
}

/**
 * The class of the lot of `folder` derived now, never a throw: the derivation, nothing when there is no work tree to
 * read, or the warning line of a derivation that could not run (a base git cannot read, a git that fails; D26, D29).
 */
export function tryDeriveLotRiskClass(params: { folder: string; cwd: string }): LotRiskRecord {
	try {
		const derivation = deriveLotRiskClass(params)
		return derivation === undefined ? {} : { derivation }
	} catch (error) {
		return { warning: notDerivedLineOf({ error }) }
	}
}

/** The warning line of a derivation that could not run: its error's first line as the reason. */
function notDerivedLineOf(params: { error: unknown }): string {
	return fillMessage({
		template: RISK_NOT_DERIVED_LINE,
		values: { reason: firstLineOf(params.error) },
	})
}

/**
 * The checkouts a derivation holds the lot to: the repository's main checkout when the lot has an identity (a lot
 * cut before an area was declared reads the area main declares since), then the work tree read.
 */
function checkoutsOf(params: { folder: string; root: string }): string[] {
	const identity = readIdentity({ lotFolder: params.folder })
	return identity === undefined || identity.repository === params.root
		? [params.root]
		: [identity.repository, params.root]
}

/**
 * The root and base a derivation reads: the identity's worktree and its lot base (else its fallback), else the cwd's
 * work tree and HEAD; undefined when there is no work tree; throws when no base reads for a store lot.
 */
function derivationSourceOf(params: {
	folder: string
	cwd: string
}): { root: string; base: string } | undefined {
	// the one reader of a lot's tree: a store lot's own worktree, else the cwd's (none: no derivation)
	const tree = lotTreeOf(params)
	if (tree === undefined || 'refusal' in tree) return undefined
	const identity = readIdentity({ lotFolder: params.folder })
	return identity === undefined
		? { root: tree.root, base: RISK_HEAD_BASE }
		: { root: tree.root, base: riskBaseOf({ root: tree.root, recorded: identity.base.commit }) }
}

/**
 * The base a store lot's class is derived against: its lot base read from git (`resolveTddBase`), so a rebase never
 * counts what main brought since the cut; else (no base branch, an unreadable stack parent) the shared fallback
 * (`fallbackLotBaseOf`), never HEAD, so the lot's own committed files always count; neither: an error naming why,
 * which the derivation reports as its not-derived warning (D26).
 */
function riskBaseOf(params: { root: string; recorded: string }): string {
	const lotBase = resolveTddBase({ root: params.root, packageJson: readPackageJson(params.root) })
	if ('kind' in lotBase && lotBase.kind === 'lot') return lotBase.commit
	const fallback = fallbackLotBaseOf({ root: params.root, recorded: params.recorded })
	if (fallback !== undefined) return fallback.commit
	// a derivation that cannot run says so (D26): `tryDeriveLotRiskClass` turns this into its warning line
	throw new Error(
		fillMessage({
			template: RISK_NO_BASE_REASON,
			values: {
				why: 'failure' in lotBase ? lotBase.failure : RISK_NO_BASE_BRANCH,
				commit: params.recorded.slice(0, SHORT_SHA_LENGTH),
			},
		}),
	)
}
