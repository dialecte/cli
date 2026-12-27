/**
 * `ownChangeOf` (RVC-1): two fingerprints of what the lot changes against its base, mode and content id before and
 * after for every file. The same work reads the same whether committed, rebased or merged; a file of the lot the base
 * touched reads different.
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { stackedRepository } from '../../../test/land-lot.ts'
import { linkLot } from '../../../test/lot-stores.ts'
import { createScratchRepository, git, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { ownChangeOf } from './own-change.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const NO_BASE =
	'no base branch is found to measure the change from: name it in "dialecte.baseBranch" of package.json'
const NO_CONFIGURED =
	'dialecte.baseBranch names gone, but there is no such branch, local or on origin'
const HEX = /^[0-9a-f]{64}$/

const LINES = 'one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten\n'
const FIRST_LINE = LINES.replace('one', 'lot')
const LAST_LINE = LINES.replace('ten', 'base')
const COMMITTED = {
	'package.json': '{ "name": "scratch", "type": "module" }\n',
	'.gitignore': 'dist/\n.dialecte/local.json\n',
	'src/a.ts': LINES,
	'src/b.ts': 'export const b = 1\n',
	'src/c.ts': 'export const c = 1\n',
	'src/a.test.ts': "import { a } from './a.ts'\nvoid a\n",
}

/** A repository on the lot branch `feat/x`, cut from `main`. */
function lotRepository(): string {
	const root = createScratchRepository(COMMITTED)
	git({ root, args: ['checkout', '-q', '-b', 'feat/x'] })
	return root
}

function commitAll(params: { root: string; message?: string }): void {
	git({ root: params.root, args: ['add', '-A'] })
	git({ root: params.root, args: ['commit', '-q', '-m', params.message ?? 'work'] })
}

/** A commit of `files` on `main`; the lot branch is checked out again. */
function commitOnMain(params: { root: string; files: Record<string, string> }): void {
	const { root, files } = params
	git({ root, args: ['checkout', '-q', 'main'] })
	writeFiles({ root, files })
	commitAll({ root, message: 'base moved' })
	git({ root, args: ['checkout', '-q', 'feat/x'] })
}

function rebase(params: { root: string; args?: string[] }): void {
	git({ root: params.root, args: ['rebase', '-q', ...(params.args ?? []), 'main'] })
}

type Scenario = {
	root: string
	/** What happens between the two readings. */
	move: () => void
}

/** The lot's committed change of `src/a.ts`'s first line, then `move`. */
function changedLot(move: (root: string) => void): Scenario {
	const root = lotRepository()
	writeFiles({ root, files: { 'src/a.ts': FIRST_LINE } })
	commitAll({ root })
	return { root, move: () => move(root) }
}

const readings: [string, () => Scenario, 'same' | 'differs', 'same' | 'differs'][] = [
	[
		'the same work committed',
		() => {
			const root = lotRepository()
			writeFiles({ root, files: { 'src/new.ts': 'export const n = 1\n' } })
			return { root, move: () => commitAll({ root }) }
		},
		'same',
		'same',
	],
	[
		'a rebase, the base touched another file',
		() =>
			changedLot((root) => {
				commitOnMain({ root, files: { 'src/c.ts': 'export const c = 2\n' } })
				rebase({ root })
			}),
		'same',
		'same',
	],
	[
		'a merge of the base, which touched another file',
		() =>
			changedLot((root) => {
				commitOnMain({ root, files: { 'src/c.ts': 'export const c = 2\n' } })
				git({ root, args: ['merge', '-q', '--no-ff', '-m', 'merge', 'main'] })
			}),
		'same',
		'same',
	],
	[
		'a rebase, the base touched a file of the lot, no conflict',
		() =>
			changedLot((root) => {
				commitOnMain({ root, files: { 'src/a.ts': LAST_LINE } })
				rebase({ root })
			}),
		'differs',
		'same',
	],
	[
		"a conflict on a file of the lot, the lot's version kept",
		() =>
			changedLot((root) => {
				commitOnMain({ root, files: { 'src/a.ts': LINES.replace('one', 'main') } })
				rebase({ root, args: ['-X', 'theirs'] })
			}),
		'differs',
		'same',
	],
	[
		'a file the lot deletes and the base edited, the deletion kept',
		() => {
			const root = lotRepository()
			git({ root, args: ['rm', '-q', 'src/b.ts'] })
			commitAll({ root })
			return {
				root,
				move: () => {
					commitOnMain({ root, files: { 'src/b.ts': 'export const b = 2\n' } })
					// stops on the modify/delete conflict
					spawnSync('git', ['merge', '-q', '-m', 'merge', 'main'], { cwd: root })
					git({ root, args: ['rm', '-q', 'src/b.ts'] })
					git({ root, args: ['commit', '-q', '--no-edit'] })
				},
			}
		},
		'differs',
		'same',
	],
	[
		'one more production edit',
		() => changedLot((root) => writeFiles({ root, files: { 'src/c.ts': 'export const c = 3\n' } })),
		'differs',
		'same',
	],
	[
		'a test-only edit',
		() =>
			changedLot((root) => writeFiles({ root, files: { 'src/a.test.ts': "void 'changed'\n" } })),
		'differs',
		'differs',
	],
	[
		'a file mode change',
		() => changedLot((root) => chmodSync(join(root, 'src/c.ts'), 0o755)),
		'differs',
		'same',
	],
	[
		'a file the repository tracks under .dialecte/',
		() =>
			changedLot((root) => {
				writeFiles({ root, files: { '.dialecte/kept.json': '{}\n' } })
				git({ root, args: ['add', '-f', '.dialecte/kept.json'] })
				git({ root, args: ['commit', '-q', '-m', 'tracked record'] })
			}),
		'differs',
		'same',
	],
	[
		'an ignored file under .dialecte/',
		() => changedLot((root) => writeFiles({ root, files: { '.dialecte/local.json': '{}\n' } })),
		'same',
		'same',
	],
	[
		'an edit put back',
		() =>
			changedLot((root) => {
				writeFiles({ root, files: { 'src/d.ts': 'export const d = 1\n' } })
				rmSync(join(root, 'src/d.ts'))
			}),
		'same',
		'same',
	],
]

function compared(params: { before: string; after: string }): 'same' | 'differs' {
	return params.before === params.after ? 'same' : 'differs'
}

describe('ownChangeOf', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(readings)('%s', (_name, given, change, tests) => {
		const { root, move } = given()
		let seen: unknown

		expect(() => {
			const before = ownChangeOf({ root })
			move()
			const after = ownChangeOf({ root })
			seen = {
				shapes: [before.change, before.tests, after.change, after.tests].every((each) =>
					HEX.test(each),
				),
				change: compared({ before: before.change, after: after.change }),
				tests: compared({ before: before.tests, after: after.tests }),
			}
		}).not.toThrow()

		expect(seen).toEqual({ shapes: true, change, tests })
	})

	it("a commit given -> that commit's tree, not the worktree's", () => {
		const { root } = changedLot(() => undefined)
		let seen: unknown

		expect(() => {
			const committed = ownChangeOf({ root })
			writeFiles({ root, files: { 'src/c.ts': 'export const c = 3\n' } })
			seen = [ownChangeOf({ root, commit: 'HEAD' }), committed]
		}).not.toThrow()

		const [ofHead, committed] = seen as unknown[]
		expect(ofHead).toEqual(committed)
	})

	it("a stacked lot -> its own change alone, not its parent's", () => {
		const stack = stackedRepository()
		writeFiles({
			root: stack.child.lotFolder,
			files: {
				'identity.json': JSON.stringify({ name: '0002-repo-y', branch: 'feat/y' }),
			},
		})
		// a lot folder is one only inside the store of the repository's git folder
		const store = join(stack.root, '.git', 'dialecte-lots')
		cpSync(stack.store, store, { recursive: true })
		linkLot({ worktree: stack.child.worktree, lotFolder: join(store, '0002-repo-y') })
		const alone = createScratchRepository()
		git({ root: alone, args: ['checkout', '-q', '-b', 'feat/y'] })
		writeFiles({ root: alone, files: { 'src/y.ts': 'export const y = 2\n' } })

		let seen: unknown

		expect(() => {
			seen = [ownChangeOf({ root: stack.child.worktree }), ownChangeOf({ root: alone })]
		}).not.toThrow()

		const [stacked, ofAlone] = seen as unknown[]
		expect(stacked).toEqual(ofAlone)
	})

	it.each([
		['no base branch', undefined, NO_BASE],
		['a configured base branch that does not exist', 'gone', NO_CONFIGURED],
	])('%s -> throws naming dialecte.baseBranch', (_name, baseBranch, message) => {
		const root = lotRepository()
		if (baseBranch !== undefined)
			writeFiles({
				root,
				files: { 'package.json': `{ "dialecte": { "baseBranch": "${baseBranch}" } }\n` },
			})
		git({ root, args: ['branch', '-m', 'main', 'trunk'] })

		expect(() => ownChangeOf({ root })).toThrow(message)
	})
})
