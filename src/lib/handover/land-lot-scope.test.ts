/**
 * `lot land` and the lot's scope (SAFE 3.4, 5.4): the lot's committed work (its base..HEAD) is held to its effective
 * scope before anything is written: a path outside refuses (exit 1) with no entry registered, no rebase, nothing pushed
 * and no pull request; the scope line comes before the design hold; work in progress is not held.
 */
import { realpathSync } from 'node:fs'

import {
	changeRequestUrlOf,
	landOnOrigin,
	parentChangeRequest,
	recordingHost,
} from '../../../test/land-lot.ts'
import { addStackedLot, lotEntryStateOf } from '../../../test/landing-lot.ts'
import { commitIn, headOf } from '../../../test/landing-repository.ts'
import { addToScope, rewritePackageIn, scopeGuardLotOf } from '../../../test/scope-guard-lot.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { hostSignatures } from '../rules/commit-messages.ts'
import { landLot } from './land-lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RecordingHost } from '../../../test/land-lot.types.ts'
import type { LandingLot } from '../../../test/landing-lot.types.ts'
import type { ScopeGuardLot } from '../../../test/scope-guard-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NOW = new Date('2026-11-21T12:00:00.000Z')

/** `lot land` of the lot through `host`. */
function land(params: { lot: LandingLot; host: RecordingHost }) {
	const { lot } = params
	return landLot({
		lot: lot.name,
		worktree: lot.worktree,
		branch: lot.branch,
		base: 'main',
		lotFolder: lot.lotFolder,
		host: params.host.host,
		now: NOW,
	})
}

/** Whether origin holds the lot's branch. */
function pushed(lot: LandingLot): boolean {
	return git({
		root: lot.repository.root,
		args: ['ls-remote', '--heads', lot.repository.origin],
	}).includes(`refs/heads/${lot.branch}`)
}

/** The lot's committed work leaves its scope: `src/out.ts` committed on its branch. */
function commitOutside(lot: LandingLot): void {
	commitIn({
		root: lot.worktree,
		files: { 'src/out.ts': 'export const out = 1\n' },
		message: 'feat: out',
	})
}

describe('lot land - the scope hold', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('committed work holding a path outside the scope -> refused, exit 1: no entry, no rebase, nothing pushed, no pull request', () => {
		const lot = scopeGuardLotOf()
		commitOutside(lot)
		const head = headOf(lot.worktree)
		const host = recordingHost()

		expect(land({ lot, host })).toEqual({
			exitCode: 1,
			lines: expect.arrayContaining([
				expect.stringContaining(`1 path(s) outside lot ${lot.name}'s scope: src/out.ts`),
				expect.stringContaining(
					`dialecte lot scope ${lot.name} --add 'src/out.ts' --by <who> --reason "<why>"`,
				),
			]),
		})
		expect({
			entry: lotEntryStateOf(lot),
			head: headOf(lot.worktree),
			pushed: pushed(lot),
			opened: host.calls.filter((call) => call.startsWith('open ')),
		}).toEqual({ entry: undefined, head, pushed: false, opened: [] })
	})

	it('outside its scope and with a design missing -> the scope line comes first', () => {
		const lot = scopeGuardLotOf({ dialecte: { risk: { high: ['src/**'] } } })
		commitOutside(lot)

		expect(
			[land({ lot, host: recordingHost() })].map(function firstLine(result) {
				return { exitCode: result.exitCode, first: result.lines[0] }
			})[0],
		).toEqual({
			exitCode: 1,
			first: expect.stringContaining(`1 path(s) outside lot ${lot.name}'s scope: src/out.ts`),
		})
	})
})

describe(
	'lot land - what the scope hold lets land (kept as today)',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('the path added with lot scope --add -> lands', () => {
			const lot = scopeGuardLotOf()
			commitOutside(lot)
			addToScope({ lot, path: 'src/out.ts' })

			expect(land({ lot, host: recordingHost() }).exitCode).toBe(0)
			expect(pushed(lot)).toBe(true)
		})

		it("a lot stacked on an open parent -> lands without the parent's paths", () => {
			const parent = scopeGuardLotOf()
			const child = addStackedLot({ lot: parent, name: '0002-repo-child', branch: 'feat/child' })
			const parentLanded = land({ lot: parent, host: recordingHost() })
			if (parentLanded.exitCode !== 0) throw new Error(parentLanded.lines.join('\n'))
			// the parent's pull request as the host holds it: the number its landing recorded, open
			const host = recordingHost({
				stacks: true,
				parent: { ...parentChangeRequest(), number: 7, url: changeRequestUrlOf(7) },
				parentBranch: parent.branch,
			})

			expect(land({ lot: child, host })).toMatchObject({ exitCode: 0 })
			expect(pushed(child)).toBe(true)
		})
	},
)

/** The lot's package names `branch` as the base branch, committed on the lot's branch. */
function nameOwnBaseBranch(params: { lot: ScopeGuardLot; branch: string }): void {
	rewritePackageIn({
		root: params.lot.worktree,
		change: function namingBase(manifest) {
			return { ...manifest, dialecte: { ...manifest.dialecte, baseBranch: params.branch } }
		},
		message: 'chore: the base branch',
	})
}

/** Moves `ref` of the lot's repository to `commit`, as nothing but a local command does. */
function moveRef(params: { lot: ScopeGuardLot; ref: string; commit: string }): void {
	git({ root: params.lot.root, args: ['update-ref', params.ref, params.commit] })
}

/** A branch `helper` pushed to origin at the lot's head. */
function pushHelper(lot: ScopeGuardLot): void {
	git({ root: lot.worktree, args: ['push', '-q', 'origin', 'HEAD:refs/heads/helper'] })
}

/** A commit of `file` on the lot's branch whose committer names a coding-agent host. */
function commitAsHost(params: { lot: ScopeGuardLot; file: string }): void {
	const signature = hostSignatures()[0] ?? 'no signature in the host table'
	const identity = signature.includes('@')
		? { name: 'Lot Helper', mail: signature }
		: { name: signature, mail: 'helper@example.test' }
	vi.stubEnv('GIT_COMMITTER_NAME', identity.name)
	vi.stubEnv('GIT_COMMITTER_EMAIL', identity.mail)
	commitIn({
		root: params.lot.worktree,
		files: { [params.file]: 'export const a = 1\n' },
		message: 'feat: a',
	})
}

/** The whole scope refusal of the lot for `paths`, as the land prints it. */
function scopeLinesOf(params: { lot: ScopeGuardLot; paths: string[] }): string[] {
	const { lot, paths } = params
	const adds = paths.map((path) => `--add '${path}'`).join(' ')
	return [
		`✗ scope  ${paths.length} path(s) outside lot ${lot.name}'s scope: ${paths.join(', ')}`,
		`  next: cd ${realpathSync(lot.root)} && npx --no-install dialecte lot scope ${lot.name} ${adds} --by <who> --reason "<why>"`,
	]
}

/** What a landing left: its answer, the lot's registry entry and head, origin's branch and the pull requests asked. */
function landedState(params: { lot: ScopeGuardLot }) {
	const { lot } = params
	const head = headOf(lot.worktree)
	const host = recordingHost()
	const result = land({ lot, host })
	return {
		result,
		entry: lotEntryStateOf(lot),
		headMoved: headOf(lot.worktree) !== head,
		pushed: pushed(lot),
		opened: host.calls.filter((call) => call.startsWith('open ')),
	}
}

/** What a refused landing leaves: the refusal's lines, nothing written or pushed. */
function refusedWith(lines: string[]) {
	return {
		result: { exitCode: 1, lines },
		entry: undefined,
		headMoved: false,
		pushed: false,
		opened: [],
	}
}

describe(
	'lot land - the scope is held against origin, whatever the lot or the repository says',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each<{ name: string; arrange: (lot: ScopeGuardLot) => void; paths: string[] }>([
			{
				name: 'the lot names its own branch as its base branch -> refused, both files named',
				arrange: function namesItself(lot) {
					commitOutside(lot)
					nameOwnBaseBranch({ lot, branch: lot.branch })
				},
				paths: ['package.json', 'src/out.ts'],
			},
			{
				name: 'the lot names another branch that holds its commits -> refused, both files named',
				arrange: function namesHolder(lot) {
					commitOutside(lot)
					nameOwnBaseBranch({ lot, branch: 'holder' })
					git({ root: lot.worktree, args: ['branch', 'holder'] })
				},
				paths: ['package.json', 'src/out.ts'],
			},
			{
				name: 'origin/HEAD set on a pushed helper at the lot head -> refused',
				arrange: function headOnHelper(lot) {
					commitOutside(lot)
					pushHelper(lot)
					git({ root: lot.root, args: ['remote', 'set-head', 'origin', 'helper'] })
				},
				paths: ['src/out.ts'],
			},
			{
				name: 'local main at the lot head -> refused',
				arrange: function mainAtHead(lot) {
					commitOutside(lot)
					moveRef({ lot, ref: 'refs/heads/main', commit: headOf(lot.worktree) })
				},
				paths: ['src/out.ts'],
			},
			{
				name: 'local main at the parent of the lot head, the work outside below it -> refused',
				arrange: function mainAtHeadParent(lot) {
					commitOutside(lot)
					const below = headOf(lot.worktree)
					commitIn({
						root: lot.worktree,
						files: { 'src/in/a.ts': 'export const a = 1\n' },
						message: 'feat: a',
					})
					moveRef({ lot, ref: 'refs/heads/main', commit: below })
				},
				paths: ['src/out.ts'],
			},
			{
				name: 'origin/main moved locally to the lot head -> refused',
				arrange: function trackingAtHead(lot) {
					commitOutside(lot)
					moveRef({ lot, ref: 'refs/remotes/origin/main', commit: headOf(lot.worktree) })
				},
				paths: ['src/out.ts'],
			},
			{
				name: 'the fetch refspec rewritten so a pushed helper reads as origin/main -> refused',
				arrange: function refspecOnHelper(lot) {
					commitOutside(lot)
					pushHelper(lot)
					git({
						root: lot.root,
						args: ['config', 'remote.origin.fetch', '+refs/heads/helper:refs/remotes/origin/main'],
					})
				},
				paths: ['src/out.ts'],
			},
		])('$name', ({ arrange, paths }) => {
			const lot = scopeGuardLotOf({ baseHeld: true })
			arrange(lot)

			expect(landedState({ lot })).toStrictEqual(refusedWith(scopeLinesOf({ lot, paths })))
		})

		it.each<{ name: string; target: string; arrange: (lot: ScopeGuardLot) => void }>([
			{
				name: 'origin/main a symbolic ref to a pushed helper at the lot head -> refused, never read as the base',
				target: 'refs/remotes/origin/helper',
				arrange: pushHelper,
			},
			{
				name: 'origin/main a symbolic ref to a local main at the parent of the lot head -> refused',
				target: 'refs/heads/main',
				arrange: function mainBelowHead(lot) {
					const below = headOf(lot.worktree)
					commitIn({
						root: lot.worktree,
						files: { 'src/in/a.ts': 'export const a = 1\n' },
						message: 'feat: a',
					})
					moveRef({ lot, ref: 'refs/heads/main', commit: below })
				},
			},
		])('$name', ({ target, arrange }) => {
			const lot = scopeGuardLotOf({ baseHeld: true })
			commitOutside(lot)
			arrange(lot)
			git({ root: lot.root, args: ['symbolic-ref', 'refs/remotes/origin/main', target] })

			expect(landedState({ lot })).toStrictEqual(
				refusedWith([
					"lot land: refs/remotes/origin/main is a symbolic ref, not a copy of origin's branch: remove it (git symbolic-ref --delete refs/remotes/origin/main), then land again, nothing pushed",
				]),
			)
		})

		it('local main at the lot head, a commit naming a coding-agent host -> the commit hold still reads it', () => {
			const lot = scopeGuardLotOf({ baseHeld: true })
			commitAsHost({ lot, file: 'src/in/a.ts' })
			moveRef({ lot, ref: 'refs/heads/main', commit: headOf(lot.worktree) })

			const state = landedState({ lot })

			expect({ ...state, result: heldCommitOf(state.result) }).toStrictEqual({
				...refusedWith([]),
				result: { exitCode: 1, lines: 1, names: true },
			})
		})

		it('local main at the lot head, the design missing -> the design hold judges the lot change', () => {
			const lot = scopeGuardLotOf({ baseHeld: true, dialecte: { risk: { high: ['src/**'] } } })
			moveRef({ lot, ref: 'refs/heads/main', commit: lot.tip })
			const host = recordingHost()

			const result = land({ lot, host })

			expect({ result, pushed: pushed(lot) }).toStrictEqual({
				result: {
					exitCode: 1,
					lines: [
						`lot land: lot ${lot.name} design missing (shared src/**): dialecte lot design ${lot.name} --from <DESIGN.md>, then approve it from the main checkout: dialecte lot design ${lot.name} --approve --by <who>; nothing pushed`,
					],
				},
				pushed: false,
			})
		})

		it.each([
			{
				name: 'rebased onto an origin main moved on outside the scope -> lands',
				args: ['rebase', '-q', 'origin/main'],
			},
			{
				name: 'merged an origin main moved on outside the scope -> lands',
				args: ['merge', '-q', '--no-ff', '-m', 'merge main', 'origin/main'],
			},
		])('$name', ({ args }) => {
			const lot = scopeGuardLotOf()
			landOnOrigin({
				origin: lot.repository.origin,
				files: { 'lib/later.ts': 'export const later = 1\n' },
			})
			git({ root: lot.worktree, args: ['fetch', '-q', 'origin'] })
			git({ root: lot.worktree, args })
			// local main stays behind: what came from origin is not the lot's own
			moveRef({ lot, ref: 'refs/heads/main', commit: lot.repository.cut })
			const host = recordingHost()

			const result = land({ lot, host })

			expect({ exitCode: result.exitCode, pushed: pushed(lot) }).toStrictEqual({
				exitCode: 0,
				pushed: true,
			})
		})
	},
)

/** A commit hold's answer reduced: its exit, its line count and whether it names a coding-agent host. */
function heldCommitOf(result: { exitCode: number; lines: string[] }) {
	return {
		exitCode: result.exitCode,
		lines: result.lines.length,
		names: /^lot land: commit [0-9a-f]+ committer names a coding-agent host/.test(
			result.lines[0] ?? '',
		),
	}
}
