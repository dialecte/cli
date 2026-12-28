/**
 * The kept answers of the throwaway proof (`proveThrowaway`) for what git status hides or ignores and for a commit only
 * a HEAD reflog holds, each with its kind: a throwaway goes only when nothing only it holds would be lost.
 */
import { join } from 'node:path'

import { createThrowawayWorkspace } from '../../../test/lot-prune-workspace.ts'
import { git, initializeRepository, writeFiles } from '../../../test/scratch-repository.ts'
import { proveThrowaway } from './throwaway-proof.ts'

import { describe, expect, it } from 'vitest'

import type { ThrowawayWorkspace } from '../../../test/lot-prune-workspace.types.ts'
import type { ThrowawayProof, ThrowawayProofParameters } from './throwaway-proof.types.ts'

/** Real repositories, worktrees and git runs: seconds on a loaded machine, never a measure of speed. */
const PROOF_CASE_TIMEOUT = 60_000

const COMMITTED = {
	'.gitignore': 'node_modules\ncoverage/\n',
	'src/index.ts': 'export {}\n',
	'src/old.ts': 'export const old = 1\n',
}

/** The round's changes in the lot worktree: one tracked file changed, one new. */
const CHANGED = {
	'src/index.ts': 'export const round = 1\n',
	'src/added.ts': 'export const added = 1\n',
}

/** A repository that keeps its synced skills out of git. */
function skillsIgnored(): Record<string, string> {
	return { ...COMMITTED, '.gitignore': 'node_modules\ncoverage/\n.claude/\n' }
}

/** The copy of a skill a sync left in the throwaway, edited since, with the manifest that lists it. */
function writeEditedCopy(throwaway: string): void {
	writeFiles({
		root: throwaway,
		files: {
			'.claude/skills/.dialecte-skills.json': '{ "installed": ["extra"] }\n',
			'.claude/skills/extra/.dialecte-skill': 'a\n',
			'.claude/skills/extra/SKILL.md': 'edited\n',
		},
	})
}

/** What a case changes after the throwaway is made, and what it hands the proof beyond its defaults. */
type Arranged = { landedTips?: string[] } | undefined

type ProofCase = {
	title: string
	committed?: Record<string, string>
	changed?: Record<string, string>
	beforeSnapshot?: (lotWorktree: string) => void
	arrange?: (workspace: ThrowawayWorkspace) => Arranged
	proof: ThrowawayProof
}

/** The proof's parameters the way `lot prune` asks it: the lot's branch, its landed tips, then the base as holders. */
function proofParameters(params: {
	workspace: ThrowawayWorkspace
	arranged: Arranged
}): ThrowawayProofParameters {
	const { workspace } = params
	const landedTips = params.arranged?.landedTips ?? []
	return {
		main: workspace.repository,
		throwaway: workspace.throwaway,
		branch: workspace.branch,
		lotFolder: workspace.lotFolder,
		round: workspace.round,
		holders: [`refs/heads/${workspace.lotBranch}`, ...landedTips, 'refs/heads/main'],
		landedTips,
		by: 'lot-prune',
	}
}

const HIDDEN_CASES: ProofCase[] = [
	{
		title: 'a coverage/ folder the package does not declare rebuilt',
		arrange: function coverage(workspace) {
			writeFiles({ root: workspace.throwaway, files: { 'coverage/index.html': '<p>run</p>\n' } })
			return undefined
		},
		proof: {
			goes: false,
			keepKind: 'files',
			kept: 'ignored files git worktree remove would delete: coverage/index.html',
		},
	},
	{
		title: 'a submodule entry (gitlink) in the index',
		arrange: function gitlink(workspace) {
			const head = git({ root: workspace.throwaway, args: ['rev-parse', 'HEAD'] }).trim()
			git({
				root: workspace.throwaway,
				args: ['update-index', '--add', '--cacheinfo', `160000,${head},vendor/sub`],
			})
			return undefined
		},
		proof: {
			goes: false,
			keepKind: 'files',
			kept: 'a submodule entry git status does not compare: vendor/sub',
		},
	},
	{
		title: 'a tracked path marked assume-unchanged, left as it is',
		arrange: function hidden(workspace) {
			git({ root: workspace.throwaway, args: ['update-index', '--assume-unchanged', 'src/old.ts'] })
			return undefined
		},
		proof: {
			goes: false,
			keepKind: 'files',
			kept: '1 path(s) hidden from git status, first: src/old.ts',
		},
	},
	{
		title: 'a round path marked skip-worktree, then edited',
		arrange: function hidden(workspace) {
			git({ root: workspace.throwaway, args: ['update-index', '--skip-worktree', 'src/index.ts'] })
			writeFiles({ root: workspace.throwaway, files: { 'src/index.ts': 'hidden edit\n' } })
			return undefined
		},
		proof: {
			goes: false,
			keepKind: 'files',
			kept: '1 path(s) hidden from git status, first: src/index.ts',
		},
	},
	{
		title: 'an untracked embedded repository',
		arrange: function embedded(workspace) {
			initializeRepository({
				root: join(workspace.throwaway, 'vendor/embedded'),
				files: { 'inside.txt': 'git status never descends here\n' },
			})
			return undefined
		},
		proof: {
			goes: false,
			keepKind: 'files',
			kept: 'an untracked folder git status does not look into: vendor/embedded/',
		},
	},
]

describe(
	'the throwaway proof: what git status hides or ignores',
	{ timeout: PROOF_CASE_TIMEOUT },
	() => {
		for (const proofCase of HIDDEN_CASES)
			it(`${proofCase.title} → ${proofCase.proof.goes ? 'goes' : 'kept'}`, () => {
				const workspace = createThrowawayWorkspace({
					committed: proofCase.committed ?? COMMITTED,
					changed: proofCase.changed ?? CHANGED,
					beforeSnapshot: proofCase.beforeSnapshot,
				})
				const arranged = proofCase.arrange?.(workspace)

				expect(proveThrowaway(proofParameters({ workspace, arranged }))).toEqual(proofCase.proof)
			})
	},
)

describe(
	'the throwaway proof: a commit only a HEAD reflog holds',
	{ timeout: PROOF_CASE_TIMEOUT },
	() => {
		it('a commit on a detached HEAD, then switched back to the throwaway branch → kept, the commit named', () => {
			const workspace = createThrowawayWorkspace({ committed: COMMITTED, changed: CHANGED })
			const root = workspace.throwaway
			git({ root, args: ['checkout', '-q', '--detach'] })
			writeFiles({ root, files: { 'detached.txt': 'only a HEAD reflog holds this\n' } })
			git({ root, args: ['add', 'detached.txt'] })
			git({ root, args: ['commit', '-q', '-m', 'review: on a detached HEAD'] })
			const detached = git({ root, args: ['rev-parse', '--short=12', 'HEAD'] }).trim()
			git({ root, args: ['checkout', '-q', workspace.branch] })

			expect(proveThrowaway(proofParameters({ workspace, arranged: undefined }))).toEqual({
				goes: false,
				keepKind: 'lostWork',
				kept: `1 commit(s) its removal would lose: ${detached}`,
			})
		})
	},
)

describe('the throwaway proof: what a skills sync wrote', { timeout: PROOF_CASE_TIMEOUT }, () => {
	it('a synced skill copy edited since → goes', () => {
		const workspace = createThrowawayWorkspace({ committed: skillsIgnored(), changed: CHANGED })
		writeEditedCopy(workspace.throwaway)

		expect(proveThrowaway(proofParameters({ workspace, arranged: undefined }))).toEqual({
			goes: true,
		})
	})

	it('a file no manifest lists beside a synced skill copy → kept, that file alone named', () => {
		const workspace = createThrowawayWorkspace({ committed: skillsIgnored(), changed: CHANGED })
		writeEditedCopy(workspace.throwaway)
		writeFiles({ root: workspace.throwaway, files: { '.claude/skills/notes.md': 'mine\n' } })

		expect(proveThrowaway(proofParameters({ workspace, arranged: undefined }))).toEqual({
			goes: false,
			keepKind: 'files',
			kept: 'ignored files git worktree remove would delete: .claude/skills/notes.md',
		})
	})
})
