/**
 * The shared areas a lot's base declares, read through git (DESIGN-GATE section 1, review round 1): `lot start` records
 * them in the lot folder (`base-declared.json`; a landing refreshes them from DG2 on), so the views, which start no
 * process, read the base's areas from that snapshot; the paths that may refuse read the base through git, as the risk
 * class does.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { readCommitOrNone } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { readBaseDeclaredHigh } from '../risk/base-declared-high.ts'
import { heldDeclaredHighOf } from '../risk/held-declared-high.ts'
import { readIdentity } from '../store/identity.ts'
import { recordText, replaceWhole } from '../store/publish.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { fallbackLotBaseOf } from '../tdd/lot-fallback-base.ts'
import { resolveTddBase } from '../tdd/tdd-base.ts'
import { viewDeclaredHighOf, viewSourcesOf } from './declared-sources.ts'
import { BASE_DECLARED_SCHEMA, RECORDED_BASE_NOTE } from './design.constants.ts'

import type { BaseUnread } from '../risk/risk.types.ts'

/**
 * Records the areas `ref`'s `package.json` declares (in the repository at `root`) as the lot's base snapshot, written
 * whole; nothing when `ref` names no commit there, nor when git cannot read its `package.json` (the earlier snapshot
 * stays, and the paths that may refuse read the base through git).
 *
 * @intent keep the base's shared areas where a view can read them without git
 * @internal
 */
export function recordBaseDeclared(params: { lotFolder: string; root: string; ref: string }): void {
	const commit = readCommitOrNone({ root: params.root, ref: params.ref })
	if (commit === undefined) return
	const globs = readBaseDeclaredHigh({ root: params.root, base: commit })
	if ('unread' in globs) return
	replaceWhole({
		path: join(params.lotFolder, STORE_FILES.baseDeclared),
		text: recordText({
			schema: BASE_DECLARED_SCHEMA,
			ref: params.ref,
			commit,
			globs,
		}),
	})
}

/**
 * The areas a lot is held to where a refusal may follow: its views' areas and those `base` declares, read through git
 * in the worktree `root` - the base the run resolved (`resolveTddBase`, the lot base the risk class, tdd and the hook
 * read); the views add the lot's base snapshot, which the risk class now holds too, so every reader that reads git
 * composes the same set. `unread` naming the read when git cannot read the base's `package.json`: never none.
 *
 * @intent read the shared areas a lot is held to, through git, for a verb that may refuse
 * @internal
 */
export function gitDeclaredHighOf(params: {
	lotFolder: string
	root: string
	base: string
}): string[] | { unread: BaseUnread } {
	const base = readBaseDeclaredHigh({ root: params.root, base: params.base })
	if ('unread' in base) return base
	return heldDeclaredHighOf({ ...viewSourcesOf(params), base })
}

/**
 * The areas `lot design`, `lot forecast` and the change request hold a lot to: through git at its lot base when its
 * worktree is there, else at its fallback base (`fallbackLotBaseOf`; never HEAD); else at the base recorded at its
 * start, with a note saying so (a pruned worktree is no reason to stop reading the lot). `unread` naming the read when
 * git cannot read that base's `package.json`.
 *
 * @intent read the shared areas of a lot for a verb that runs outside its worktree, or the read git could not make
 * @internal
 */
export function lotDeclaredHighReadOf(params: {
	lotFolder: string
}): { globs: string[]; note?: string } | { unread: BaseUnread } {
	const identity = readIdentity(params)
	if (identity === undefined) return { globs: viewDeclaredHighOf(params) }
	const { worktree } = identity
	if (worktree !== null && existsSync(worktree)) {
		const lotBase = resolveTddBase({ root: worktree, packageJson: readPackageJson(worktree) })
		// never HEAD: a glob the lot dropped would stop holding it; no lot base: the shared fallback
		const base =
			'kind' in lotBase && lotBase.kind === 'lot'
				? lotBase.commit
				: fallbackLotBaseOf({ root: worktree, recorded: identity.base.commit })?.commit
		if (base !== undefined) {
			const globs = gitDeclaredHighOf({ ...params, root: worktree, base })
			return 'unread' in globs ? globs : { globs }
		}
	}
	const globs = gitDeclaredHighOf({
		...params,
		root: identity.repository,
		base: identity.base.commit,
	})
	if ('unread' in globs) return globs
	return {
		globs,
		note: fillMessage({
			template: RECORDED_BASE_NOTE,
			values: { commit: identity.base.commit.slice(0, SHORT_SHA_LENGTH) },
		}),
	}
}

/**
 * The areas a view holds a lot to (`lotDeclaredHighReadOf`): when git cannot read the base, the views' areas, with the
 * unread line as the note in place of any other; a display never refuses.
 *
 * @intent read the shared areas of a lot for a view, which shows a base git cannot read and goes on
 * @internal
 */
export function lotGitDeclaredHighOf(params: { lotFolder: string }): {
	globs: string[]
	note?: string
} {
	const read = lotDeclaredHighReadOf(params)
	if ('unread' in read) return { globs: viewDeclaredHighOf(params), note: read.unread.text }
	return read
}
