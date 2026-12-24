/** The base a scoped step selects against, and a step of the CI check job reads: one answer per run. */
import { readGateSource } from '../ci/local-check-steps.ts'
import { realPathOf } from '../file-system.ts'
import { isAncestorCommit, readGit, tryReadGit } from '../git.ts'
import { readLiveHandoverRun, unconfirmedRefusalOf } from '../handover/live-handover-run.ts'
import { readPackageJson } from '../package-json.ts'
import { DEFAULT_BASE_BRANCH } from '../worktree/worktree.constants.ts'
import {
	BASE_BRANCH_REFS,
	FULL_OBJECT_ID_PATTERN,
	GATE_BASE_REFUSAL,
	HANDOVER_BASE_IGNORED_REASONS,
	HANDOVER_BASE_VARIABLES,
	HANDOVER_HALF_GIVEN_REASONS,
	LOCAL_BRANCH_REF,
	NO_BASE_BRANCH_FOUND,
	DIVERGED_BASE_NOTE,
	NO_BASE_BRANCH_NOTE,
	NO_CONFIGURED_BASE_BRANCH,
	ORIGIN_BRANCH_REF_PREFIX,
	ORIGIN_DEFAULT_BRANCH_REF,
	GATE_HOOK_COMMAND_PATTERN,
	NPM_RUN_PATTERN,
	SECOND_DEFAULT_BASE_BRANCH,
} from './gate-base.constants.ts'
import { GATE_LIST_NAMES } from './gate-config.constants.ts'
import { gateSourceOf, needsBase, resolveGateSteps, resolveHookSteps } from './gate-config.ts'

import type { GateSource } from '../ci/local-check-steps.types.ts'
import type { CommitHookFile } from '../git-hooks.types.ts'
import type { LiveHandoverRun } from '../handover/live-handover-run.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { Refusal } from '../refusal.types.ts'
import type {
	BaseBranchRef,
	BaseRef,
	BaseRefDivergence,
	GateBase,
	GivenHandoverBase,
	HandoverBase,
	UsedGateBase,
} from './gate-base.types.ts'

/**
 * The base of the gate in the worktree `root`, resolved once per run:
 * 1. `ref` (`--base`): the merge-base of HEAD and the ref, else the commit it names; neither → a refusal;
 * 2. `handoverBase`: honoured when a live hand-over run is that folder's and the base is a full commit id, an
 *    ancestor of (or equal to) HEAD and of the base branch; else ignored, the reason in `ignored`;
 * 3. the base branch (`findBaseBranchRef`): its merge-base with HEAD; a set `dialecte.baseBranch` naming no
 *    branch is a refusal;
 * 4. none of these: the empty tree, with a note naming the base branch (main when none was found).
 *
 * `head` is the commit the base is resolved for (default HEAD): a hand-over resolves it on its lots file's HEAD.
 */
export function resolveGateBase(params: {
	root: string
	ref?: string
	handoverBase?: HandoverBase
	head?: string
}): GateBase | Refusal {
	const { root } = params
	const head = params.head ?? 'HEAD'
	if (params.ref !== undefined) return resolveFlagBase({ root, ref: params.ref, head })
	const packageJson = readPackageJson(root)
	const found = findBaseBranchRef({ root, packageJson })
	// a named override never falls through; nothing found at all keeps rule 4's fallback
	if ('refusal' in found && packageJson.dialecte?.baseBranch !== undefined) return found
	const branch = 'refusal' in found ? DEFAULT_BASE_BRANCH : found.branch
	const branchRef = 'refusal' in found ? undefined : found.ref
	const live = params.handoverBase === undefined ? undefined : readLiveHandoverRun({ root })
	if (live !== undefined && 'unconfirmed' in live)
		return { refusal: unconfirmedRefusalOf({ unconfirmed: live.unconfirmed }) }
	const ignored =
		params.handoverBase === undefined
			? undefined
			: findHandoverBaseProblem({ root, handoverBase: params.handoverBase, live, branchRef, head })
	if (params.handoverBase !== undefined && ignored === undefined)
		return { commit: params.handoverBase.commit, source: 'handover' }
	const mergeBase =
		branchRef === undefined ? undefined : baseBranchMergeBaseOf({ root, head, ref: branchRef })
	const diverged = 'refusal' in found ? undefined : found.diverged
	const resolved: GateBase = mergeBase
		? {
				commit: mergeBase,
				source: 'base-branch',
				...(diverged && { note: divergedNoteOf({ branch, diverged }) }),
			}
		: {
				commit: readEmptyTree(root),
				source: 'none',
				note: NO_BASE_BRANCH_NOTE.replace('{branch}', () => branch),
			}
	return ignored === undefined ? resolved : { ...resolved, ignored }
}

/**
 * Where `head` left the base branch read at `ref`: their merge-base, undefined when git finds none (unrelated
 * histories, an unknown ref).
 *
 * @intent read where a change left its base branch, one call for every reader
 * @internal
 */
export function baseBranchMergeBaseOf(params: {
	root: string
	head: string
	ref: string
}): string | undefined {
	return (
		tryReadGit({ root: params.root, args: ['merge-base', params.head, params.ref] })?.trim() ||
		undefined
	)
}

/** The note of a local `branch` diverged from origin's (`readBaseRef` then reads origin's): the commits it lacks. */
function divergedNoteOf(params: { branch: string; diverged: BaseRefDivergence }): string {
	return DIVERGED_BASE_NOTE.replaceAll('{branch}', () => params.branch).replace(
		'{count}',
		String(params.diverged.count),
	)
}

/** The id of the empty tree in the repository of `root`, as git computes it (`hash-object -t tree /dev/null`). */
export function readEmptyTree(root: string): string {
	return readGit({ root, args: ['hash-object', '-t', 'tree', '/dev/null'] }).trim()
}

/**
 * True when any resolved gate list (fast, full, release, the hook list) holds a step reading the base (`needsBase`:
 * scoped, or reading `BASE`), resolved from the gate source given, or from a package.json alone (no CI check job).
 */
export function hasScopedStep(input: GateSource | PackageJson): boolean {
	const source = sourceOfInput(input)
	return (
		GATE_LIST_NAMES.some(function listNeedsBase(mode) {
			return needsBase(resolveGateSteps({ source, mode }))
		}) || needsBase(resolveHookSteps({ source }))
	)
}

/**
 * The base records of the package at `root` are read against, resolved once on `head` (default HEAD) by rules 3
 * and 4 (the base branch's merge-base, else the empty tree); undefined when no gate list reads a base
 * (`hasScopedStep` over `readGateSource`: a lot's hook list is its base branch tip's, or its own when this cli refuses that gate; no base is read then); the refusal of a set
 * `dialecte.baseBranch` naming no branch, never read as no base. The card, the recap, the rehearsal plan, contrib's
 * lookup and a hand-over run use it.
 */
export function resolveConfiguredBase(params: {
	root: string
	packageJson: PackageJson
	head?: string
}): UsedGateBase | Refusal | undefined {
	// only the hook refuses a tip gate this cli cannot read: here the lot's own source decides
	const source = readGateSource({
		root: params.root,
		packageJson: params.packageJson,
		ignoreRefusedTier: true,
	})
	if (!hasScopedStep(source)) return undefined
	const resolved = resolveGateBase({
		root: params.root,
		...(params.head !== undefined && { head: params.head }),
	})
	if ('refusal' in resolved) return resolved
	return { commit: resolved.commit, source: resolved.source }
}

/**
 * True when a step `gate --hook` runs (`resolveHookSteps`) reads the base (`needsBase`): the hook then prints the base
 * it used, and a hand-over keys its hook records with that base. Resolved from the gate source given, or from a
 * package.json alone (no CI check job).
 */
export function hasScopedHookStep(input: GateSource | PackageJson): boolean {
	return needsBase(resolveHookSteps({ source: sourceOfInput(input) }))
}

/**
 * True when a hook record folds the base its hook printed: the hook runs `gate --hook` (`runsGateHook`) and a step it
 * runs reads the base (`hasScopedHookStep`). Another hook (`npm run check`) prints no base: its record keys on its
 * files.
 */
export function foldsHookBase(params: {
	source: GateSource
	hookFiles: readonly CommitHookFile[]
}): boolean {
	return (
		runsGateHook({ packageJson: params.source.packageJson, hookFiles: params.hookFiles }) &&
		hasScopedHookStep(params.source)
	)
}

/** A gate source, or a package.json alone read as one with no CI check job. */
function sourceOfInput(input: GateSource | PackageJson): GateSource {
	return 'checkJob' in input ? input : gateSourceOf({ packageJson: input })
}

/**
 * True when one of `hookFiles` runs `gate --hook`: in its own text, or in a package script it reaches through
 * `npm run <script>`, followed through the scripts that script runs in turn.
 */
export function runsGateHook(params: {
	packageJson: PackageJson
	hookFiles: readonly CommitHookFile[]
}): boolean {
	const scripts = params.packageJson.scripts ?? {}
	const seen = new Set<string>()
	const pending = params.hookFiles.map((file) => file.bytes.toString('utf8'))
	for (let text = pending.pop(); text !== undefined; text = pending.pop()) {
		if (GATE_HOOK_COMMAND_PATTERN.test(text)) return true
		for (const [, name] of text.matchAll(NPM_RUN_PATTERN)) {
			const script = scripts[name]
			if (script === undefined || seen.has(name)) continue
			seen.add(name)
			pending.push(script)
		}
	}
	return false
}

/**
 * The hand-over base in `environment` (the one the cli was given): both variables give it; one without the other
 * is ignored, with why; neither gives nothing.
 */
export function readGivenHandoverBase(environment: Readonly<NodeJS.ProcessEnv>): GivenHandoverBase {
	const commit = environment[HANDOVER_BASE_VARIABLES.base]
	const folder = environment[HANDOVER_BASE_VARIABLES.folder]
	if (commit !== undefined && folder !== undefined) return { handoverBase: { commit, folder } }
	if (commit !== undefined)
		return { ignored: HANDOVER_HALF_GIVEN_REASONS.baseOnly.replace('{value}', commit) }
	if (folder !== undefined)
		return { ignored: HANDOVER_HALF_GIVEN_REASONS.folderOnly.replace('{value}', folder) }
	return {}
}

/**
 * Rule 1 (`--base <ref>`): the merge-base of `head` and `ref`, else the commit `ref` names, else a refusal naming it;
 * the one reader of a `--base` flag for gate, tdd and rules.
 *
 * @intent resolve a --base flag to the commit a change is measured from
 * @internal
 */
export function resolveFlagBase(params: {
	root: string
	ref: string
	head: string
}): GateBase | Refusal {
	const { root, ref } = params
	const commit =
		tryReadGit({ root, args: ['merge-base', params.head, ref] }) ??
		tryReadGit({ root, args: ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`] })
	return commit
		? { commit: commit.trim(), source: 'flag' }
		: { refusal: GATE_BASE_REFUSAL.replace('{ref}', () => ref) }
}

/**
 * The base branch of the repository at `root`, first found wins: `dialecte.baseBranch`, origin's default branch
 * (`refs/remotes/origin/HEAD`), `main`, `master`; each read by `findBaseRef` (the newer of the local branch and
 * origin's, origin when they diverged: the remote is the truth once a queue lands on the host). A set
 * `dialecte.baseBranch` with neither ref, or nothing found, is a refusal.
 */
export function findBaseBranchRef(params: {
	root: string
	packageJson: PackageJson
}): BaseBranchRef | Refusal {
	const { root } = params
	const configured = params.packageJson.dialecte?.baseBranch
	if (configured !== undefined) {
		const read = readBaseRef({ root, branch: configured })
		// a branch name taken as it is (a `$` in it is no replacement pattern), here and below
		return read === undefined
			? { refusal: NO_CONFIGURED_BASE_BRANCH.replace('{branch}', () => configured) }
			: { ...read, branch: configured, source: 'config' }
	}
	const originDefault = findOriginDefaultBranchRef(root)
	if (originDefault !== undefined) return originDefault
	const main = readBaseRef({ root, branch: DEFAULT_BASE_BRANCH })
	if (main !== undefined) return { ...main, branch: DEFAULT_BASE_BRANCH, source: 'main' }
	const master = readBaseRef({ root, branch: SECOND_DEFAULT_BASE_BRANCH })
	if (master !== undefined)
		return { ...master, branch: SECOND_DEFAULT_BASE_BRANCH, source: 'master' }
	return { refusal: NO_BASE_BRANCH_FOUND }
}

/**
 * The ref a base branch is read from: the local branch or origin's, whichever is newer (origin's when the local one is
 * an ancestor of it, the local one when origin's is an ancestor of it or they are the same), origin's when they
 * diverged - the queue lands on the host, so a local base branch goes stale; the one that exists when only one does;
 * undefined when neither names a commit. A lot's own branch is never read this way (`findBranchRef`).
 *
 * @intent read the base branch from the remote whenever the local copy is behind it
 * @internal
 */
export function findBaseRef(params: { root: string; branch: string }): string | undefined {
	return readBaseRef(params)?.ref
}

/**
 * `findBaseRef`'s ref, with the divergence when the local branch and origin's diverged: the count of the commits
 * origin's lacks (`rev-list --count origin..local`), none when the local one is only behind origin's.
 */
function readBaseRef(params: { root: string; branch: string }): BaseRef | undefined {
	const { root } = params
	const local = LOCAL_BRANCH_REF.replace('{branch}', () => params.branch)
	const origin = `${ORIGIN_BRANCH_REF_PREFIX}${params.branch}`
	const hasLocal = isCommitRef({ root, ref: local })
	const hasOrigin = isCommitRef({ root, ref: origin })
	if (!hasOrigin) return hasLocal ? { ref: local } : undefined
	if (!hasLocal) return { ref: origin }
	// only ahead of origin's, or the same: the local one is read, nothing moved
	if (isAncestorCommit({ root, ancestor: origin, descendant: local })) return { ref: local }
	// behind origin's (none of its own) or diverged (some): origin's is read
	const count = Number(readGit({ root, args: ['rev-list', '--count', `${origin}..${local}`] }))
	return count > 0 ? { ref: origin, diverged: { count } } : { ref: origin }
}

/** The ref of `branch`: the local branch, else origin's; undefined when neither names a commit. */
export function findBranchRef(params: { root: string; branch: string }): string | undefined {
	return BASE_BRANCH_REFS.map((pattern) => pattern.replace('{branch}', () => params.branch)).find(
		function refExists(ref) {
			return isCommitRef({ root: params.root, ref })
		},
	)
}

/**
 * Origin's default branch (`refs/remotes/origin/HEAD`), read by `findBaseRef`; undefined when
 * there is no `origin/HEAD` or it points to a ref that names no commit (a deleted branch).
 */
function findOriginDefaultBranchRef(root: string): BaseBranchRef | undefined {
	const target = tryReadGit({
		root,
		args: ['symbolic-ref', '--quiet', ORIGIN_DEFAULT_BRANCH_REF],
	})?.trim()
	if (target === undefined || !target.startsWith(ORIGIN_BRANCH_REF_PREFIX)) return undefined
	if (!isCommitRef({ root, ref: target })) return undefined
	const branch = target.slice(ORIGIN_BRANCH_REF_PREFIX.length)
	return { ...(readBaseRef({ root, branch }) ?? { ref: target }), branch, source: 'origin-head' }
}

/** `ref` names a commit in the repository at `root`. */
function isCommitRef(params: { root: string; ref: string }): boolean {
	return (
		tryReadGit({
			root: params.root,
			args: ['rev-parse', '--verify', '--quiet', `${params.ref}^{commit}`],
		}) !== undefined
	)
}

/**
 * Why the hand-over base cannot be honoured, or undefined when it can: the live run, then the id, then the base
 * branch, then the ancestry (`head` first).
 */
function findHandoverBaseProblem(params: {
	root: string
	handoverBase: HandoverBase
	live: LiveHandoverRun | undefined
	branchRef: string | undefined
	head: string
}): string | undefined {
	const { root, branchRef, live } = params
	const { commit, folder } = params.handoverBase
	function reason(template: string): string {
		return template
			.replace('{base}', commit)
			.replace('{folder}', () => folder)
			.replace('{live}', () => live?.folder ?? '')
			.replace('{ref}', () => branchRef ?? '')
	}
	if (live === undefined) return reason(HANDOVER_BASE_IGNORED_REASONS.noLiveRun)
	if (realPathOf(live.folder) !== realPathOf(folder))
		return reason(HANDOVER_BASE_IGNORED_REASONS.otherFolder)
	if (!isFullCommitId({ root, commit })) return reason(HANDOVER_BASE_IGNORED_REASONS.notACommit)
	if (branchRef === undefined) return reason(HANDOVER_BASE_IGNORED_REASONS.noBaseBranch)
	if (!isAncestorCommit({ root, ancestor: commit, descendant: params.head }))
		return reason(HANDOVER_BASE_IGNORED_REASONS.notAncestorOfHead)
	if (!isAncestorCommit({ root, ancestor: commit, descendant: branchRef }))
		return reason(HANDOVER_BASE_IGNORED_REASONS.notAncestorOfBaseBranch)
	return undefined
}

/** `commit` is spelled as a full object id and names a commit the repository holds. */
function isFullCommitId(params: { root: string; commit: string }): boolean {
	if (!FULL_OBJECT_ID_PATTERN.test(params.commit)) return false
	return (
		tryReadGit({ root: params.root, args: ['cat-file', '-t', params.commit] })?.trim() === 'commit'
	)
}
