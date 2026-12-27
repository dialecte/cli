/** The commit a store lot was cut at, as its identity records it and git has it. */
import { tryReadGit } from '../git.ts'
import { readIdentity } from '../store/identity.ts'

import type { LotCut } from './lot-cut.types.ts'

/** The cut of the store lot holding the worktree at `root`: its identity's `base.commit`, checked against git there. */
export function lotCutOf(params: { root: string; lotFolder: string | undefined }): LotCut {
	const { root, lotFolder } = params
	const identity = lotFolder === undefined ? undefined : readIdentity({ lotFolder })
	if (identity === undefined) return { kind: 'none' }
	const commit: unknown = identity.base?.commit
	if (typeof commit !== 'string') return { kind: 'unrecorded' }
	const found = tryReadGit({ root, args: ['cat-file', '-e', `${commit}^{commit}`] })
	return { kind: found === undefined ? 'absent' : 'commit', commit }
}
