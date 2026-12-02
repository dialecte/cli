/**
 * `installOwnCommitHook` and the hook it installs, run for real in scratch repositories: the lot worktree links
 * `.dialecte/lot` to a lot folder of its own, the hook records each commit the worktree creates (a commit, an amend, a
 * rebase's copies of recorded commits, a merge commit made there) and nothing it only brings (a fast-forward, a merge
 * commit another ref holds, a rebase's copy of a brought commit), and nothing outside a lot worktree. The install
 * writes only the config entries missing, `.command` before `.event`, retries a locked config, and on a failure leaves
 * no `.event` without its `.command` and removes only the files it created.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	branchWithCommits,
	commitIn,
	editOnOrigin,
	expectedOwnHookEntries,
	fastForwardTo,
	headOf,
	linkedLotRepositoryOf,
	mergeCommitIn,
	mergeOnOrigin,
	ownCommitLinesFor,
	ownCommitLinesOf,
	ownHookEntriesOf,
	realGitConfigWrite,
	rebaseOnto,
	refusingSecondCommand,
	writeOwnCommits,
	writeOwnHookEntries,
} from '../../../test/landing-repository.ts'
import { snapshotOf } from '../../../test/lot-start-workspace.ts'
import { git, temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { belowGitFloor, gitVersionOf, readGitVersion } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { installOwnCommitHook } from './own-commit-hook.ts'
import {
	OWN_COMMIT_CONFIG_RETRIES,
	OWN_COMMIT_GIT_FLOOR,
	OWN_COMMIT_HOOK_FILE,
	OWN_COMMIT_HOOK_SCRIPT,
	OWN_COMMIT_NOTES,
	OWN_COMMITS_FILE,
} from './own-commits.constants.ts'

import { describe, expect, it } from 'vitest'

import type { LinkedLotRepository } from '../../../test/landing-repository.types.ts'
import type { WriteGitConfigFunction } from './own-commits.types.ts'

/** A file only main writes: main moving on without touching the lot's lines. */
const MAIN_ONLY = { 'src/main.ts': 'export const main = 1\n' }

/** A refusal of a config write that is no lock: never retried. */
const CONFIG_REFUSAL = 'error: the configuration refused this write'

/** Git's refusal of a config write while another process holds the lock. */
const CONFIG_LOCKED = 'error: could not lock config file .git/config: File exists'

/** A commit of the lot's worktree (`src/<name>.ts`): its id. */
function commitLot(params: { linked: LinkedLotRepository; name: string }): string {
	return commitIn({
		root: params.linked.repository.worktree,
		files: { [`src/${params.name}.ts`]: `export const ${params.name} = 1\n` },
		message: `feat(x): ${params.name}`,
	})
}

/** The lot's branch reset to its cut: a lot with no commit of its own yet. */
function resetToCut(linked: LinkedLotRepository): void {
	git({
		root: linked.repository.worktree,
		args: ['reset', '-q', '--hard', linked.repository.cut],
	})
}

/** What a hook row does once the hook is installed, and the record lines it expects. */
type HookRow = { title: string; act: (linked: LinkedLotRepository) => string[] }

const HOOK_ROWS: HookRow[] = [
	{
		title: 'K1: a commit in the lot worktree -> recorded',
		act: (linked) => ownCommitLinesFor([commitLot({ linked, name: 'one' })]),
	},
	{
		title: 'K2: a commit, then amended -> both the commit and its amend recorded',
		act: (linked) => {
			const first = commitLot({ linked, name: 'one' })
			git({
				root: linked.repository.worktree,
				args: ['commit', '-q', '--amend', '-m', 'feat(x): one amended'],
			})
			return ownCommitLinesFor([first, headOf(linked.repository.worktree)])
		},
	},
	{
		title: "K3: two commits rebased onto origin's moved main -> their copies recorded after them",
		act: (linked) => {
			const first = commitLot({ linked, name: 'one' })
			const second = commitLot({ linked, name: 'two' })
			editOnOrigin({ repository: linked.repository, files: MAIN_ONLY })
			const secondCopy = rebaseOnto({ worktree: linked.repository.worktree, onto: 'origin/main' })
			const firstCopy = git({
				root: linked.repository.worktree,
				args: ['rev-parse', 'HEAD~1'],
			}).trim()
			return ownCommitLinesFor([first, second, firstCopy, secondCopy])
		},
	},
	{
		title:
			"K4: fast-forwarded to a local main holding L, then rebased onto origin's main (L copied) -> neither L nor its copy recorded",
		act: (linked) => {
			resetToCut(linked)
			commitIn({
				root: linked.repository.root,
				files: { 'src/local.ts': 'export const local = 1\n' },
				message: 'feat: local main',
			})
			fastForwardTo({ worktree: linked.repository.worktree, ref: 'main' })
			editOnOrigin({ repository: linked.repository, files: MAIN_ONLY })
			rebaseOnto({ worktree: linked.repository.worktree, onto: 'origin/main' })
			return []
		},
	},
	{
		title:
			"K5: origin's main merged by --ff-only, then by a fast-forward merge -m -> nothing recorded",
		act: (linked) => {
			resetToCut(linked)
			editOnOrigin({ repository: linked.repository, files: MAIN_ONLY })
			fastForwardTo({ worktree: linked.repository.worktree, ref: 'origin/main' })
			editOnOrigin({
				repository: linked.repository,
				files: { 'src/main.ts': 'export const main = 2\n' },
			})
			git({
				root: linked.repository.worktree,
				args: ['merge', '-q', '-m', 'sync', 'origin/main'],
			})
			return []
		},
	},
	{
		title:
			"K6: origin's main merged --no-ff (a merge commit created here) -> the merge commit recorded",
		act: (linked) => {
			editOnOrigin({ repository: linked.repository, files: MAIN_ONLY })
			return ownCommitLinesFor([
				mergeCommitIn({ root: linked.repository.worktree, topic: 'origin/main' }),
			])
		},
	},
	{
		title: "K7: fast-forwarded to origin's merge commit (another ref holds it) -> nothing recorded",
		act: (linked) => {
			resetToCut(linked)
			branchWithCommits({
				repository: linked.repository,
				branch: 'feat/side',
				from: linked.repository.cut,
				commits: [{ files: { 'src/side.ts': 'export const side = 1\n' }, message: 'feat: side' }],
			})
			mergeOnOrigin({ repository: linked.repository, how: 'merge-commit', branch: 'feat/side' })
			fastForwardTo({ worktree: linked.repository.worktree, ref: 'origin/main' })
			return []
		},
	},
	{
		title: 'K9: a commit made with --no-verify -> recorded',
		act: (linked) => {
			writeFiles({
				root: linked.repository.worktree,
				files: { 'src/unverified.ts': 'export const unverified = 1\n' },
			})
			git({ root: linked.repository.worktree, args: ['add', '-A'] })
			git({
				root: linked.repository.worktree,
				args: ['commit', '-q', '--no-verify', '-m', 'feat(x): unverified'],
			})
			return ownCommitLinesFor([headOf(linked.repository.worktree)])
		},
	},
]

describe('the own-commit hook, run by git', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('K0: the machine s git -> at least the floor of hooks in git s configuration, so no real-hook row passes vacuously', () => {
		const version = gitVersionOf({
			text: readGitVersion({ root: temporaryFolder('dialecte-git-version-') }),
		})

		expect(
			{
				readable: version !== undefined,
				below: version === undefined || belowGitFloor({ version, floor: OWN_COMMIT_GIT_FLOOR }),
			},
			`the real-hook rows need git ${OWN_COMMIT_GIT_FLOOR.join('.')}.0 or later`,
		).toEqual({ readable: true, below: false })
	})

	for (const row of HOOK_ROWS)
		it(row.title, () => {
			const linked = linkedLotRepositoryOf()

			expect(
				installOwnCommitHook({ root: linked.repository.root, lotFolder: linked.lotFolder }),
			).toEqual({ recorded: true })
			const expected = row.act(linked)
			expect(ownCommitLinesOf({ lotFolder: linked.lotFolder })).toEqual(expected)
		})

	it('K8: a commit in the main checkout (no .dialecte/lot) -> exit 0, no file of the lot folder touched', () => {
		const linked = linkedLotRepositoryOf()

		expect(
			installOwnCommitHook({ root: linked.repository.root, lotFolder: linked.lotFolder }),
		).toEqual({ recorded: true })
		const before = snapshotOf(linked.lotFolder)
		commitIn({
			root: linked.repository.root,
			files: { 'src/main.ts': 'export const main = 1\n' },
			message: 'feat: on main',
		})
		expect(snapshotOf(linked.lotFolder)).toEqual(before)
	})

	it('K10: a tracked .dialecte/lot folder (no link) holding a hook script in a checkout -> the script never runs', () => {
		const linked = linkedLotRepositoryOf()
		const { root } = linked.repository
		const marker = join(temporaryFolder('dialecte-hook-marker-'), 'ran')

		expect(installOwnCommitHook({ root, lotFolder: linked.lotFolder })).toEqual({
			recorded: true,
		})
		writeFiles({
			root,
			files: {
				[`.dialecte/lot/${OWN_COMMIT_HOOK_FILE}`]: `touch '${marker}'\n`,
				[`.dialecte/lot/${OWN_COMMITS_FILE}`]: '',
			},
		})
		git({ root, args: ['add', '-f', '.dialecte'] })
		git({ root, args: ['commit', '-q', '-m', 'chore: a tracked lot folder'] })
		commitIn({ root, files: { 'src/main.ts': 'export const main = 1\n' }, message: 'feat: after' })
		expect(existsSync(marker)).toBe(false)
	})
})

describe('installOwnCommitHook', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a fresh repository (no entry yet) -> the six entries written, the record and the script written, recorded, no note', () => {
		const linked = linkedLotRepositoryOf()

		expect(
			installOwnCommitHook({ root: linked.repository.root, lotFolder: linked.lotFolder }),
		).toEqual({ recorded: true })
		expect({
			entries: ownHookEntriesOf({ root: linked.repository.root }),
			record: ownCommitLinesOf({ lotFolder: linked.lotFolder }),
			script: readFileSync(join(linked.lotFolder, OWN_COMMIT_HOOK_FILE), 'utf8'),
		}).toEqual({ entries: expectedOwnHookEntries(), record: [], script: OWN_COMMIT_HOOK_SCRIPT })
	})

	it('K11: installed twice, a commit recorded between -> one entry per hook, the record keeps the commit', () => {
		const linked = linkedLotRepositoryOf()
		const { root } = linked.repository

		expect(installOwnCommitHook({ root, lotFolder: linked.lotFolder })).toEqual({
			recorded: true,
		})
		const commit = commitLot({ linked, name: 'one' })
		expect(installOwnCommitHook({ root, lotFolder: linked.lotFolder })).toEqual({
			recorded: true,
		})
		expect({
			entries: ownHookEntriesOf({ root }),
			record: ownCommitLinesOf({ lotFolder: linked.lotFolder }),
		}).toEqual({ entries: expectedOwnHookEntries(), record: ownCommitLinesFor([commit]) })
	})

	it('K12: the config refusing the second .command -> no .event without its .command, a real commit exits 0, the files it made removed, the config note with the reason', () => {
		const linked = linkedLotRepositoryOf()
		const { root } = linked.repository
		const writeGitConfig = refusingSecondCommand(CONFIG_REFUSAL)

		expect(
			installOwnCommitHook({ root, lotFolder: linked.lotFolder, seams: { writeGitConfig } }),
		).toEqual({
			recorded: false,
			note: fillMessage({
				template: OWN_COMMIT_NOTES.configFailed,
				values: { reason: CONFIG_REFUSAL },
			}),
		})
		const entries = ownHookEntriesOf({ root })
		const committed = spawnSync(
			'git',
			['commit', '-q', '--allow-empty', '-m', 'chore: still commits'],
			{
				cwd: linked.repository.worktree,
				encoding: 'utf8',
			},
		)
		expect({
			orphanEvents: entries
				.map((entry) => entry.split(' ')[0])
				.filter((key) => key.endsWith('.event'))
				.filter(
					(key) =>
						!entries.some((entry) => entry.startsWith(`${key.replace(/\.event$/, '.command')} `)),
				),
			commitExit: committed.status,
			record: existsSync(join(linked.lotFolder, OWN_COMMITS_FILE)),
			script: existsSync(join(linked.lotFolder, OWN_COMMIT_HOOK_FILE)),
		}).toEqual({ orphanEvents: [], commitExit: 0, record: false, script: false })
	})

	it('K13: the six entries already there, the config locked for every write -> recorded, no config write tried, no note', () => {
		const linked = linkedLotRepositoryOf()
		const { root } = linked.repository
		writeOwnHookEntries({ root })
		const tried: string[] = []
		function writeGitConfig(call: Parameters<WriteGitConfigFunction>[0]): void {
			tried.push(call.key)
			throw new Error(CONFIG_LOCKED)
		}

		expect(
			installOwnCommitHook({ root, lotFolder: linked.lotFolder, seams: { writeGitConfig } }),
		).toEqual({ recorded: true })
		expect({
			tried,
			record: ownCommitLinesOf({ lotFolder: linked.lotFolder }),
			script: existsSync(join(linked.lotFolder, OWN_COMMIT_HOOK_FILE)),
		}).toEqual({ tried: [], record: [], script: true })
	})

	it('K14: one entry missing, the config locked twice then free -> written on the third try after two pauses, recorded, no note', () => {
		const linked = linkedLotRepositoryOf()
		const { root } = linked.repository
		writeOwnHookEntries({ root, except: 'post-rewrite.event' })
		const tried: string[] = []
		const pauses: number[] = []
		function writeGitConfig(call: Parameters<WriteGitConfigFunction>[0]): void {
			tried.push(call.key)
			if (tried.length <= 2) throw new Error(CONFIG_LOCKED)
			realGitConfigWrite(call)
		}

		expect(
			installOwnCommitHook({
				root,
				lotFolder: linked.lotFolder,
				seams: {
					writeGitConfig,
					pause: function recordPause(milliseconds) {
						pauses.push(milliseconds)
					},
				},
			}),
		).toEqual({ recorded: true })
		expect({ tried, pauses, entries: ownHookEntriesOf({ root }) }).toEqual({
			tried: Array.from({ length: 3 }, () => 'hook.dialecte-own-post-rewrite.event'),
			pauses: [OWN_COMMIT_CONFIG_RETRIES.delayMs, OWN_COMMIT_CONFIG_RETRIES.delayMs],
			entries: expectedOwnHookEntries(),
		})
	})

	it('K15: a live record (one commit) and a config failure -> the record kept, recorded with the kept note', () => {
		const linked = linkedLotRepositoryOf()
		const { root } = linked.repository
		writeOwnCommits({ lotFolder: linked.lotFolder, commits: [linked.repository.tip] })
		function writeGitConfig(): void {
			throw new Error(CONFIG_REFUSAL)
		}

		expect(
			installOwnCommitHook({ root, lotFolder: linked.lotFolder, seams: { writeGitConfig } }),
		).toEqual({
			recorded: true,
			note: fillMessage({
				template: OWN_COMMIT_NOTES.configFailedKept,
				values: { reason: CONFIG_REFUSAL },
			}),
		})
		expect(ownCommitLinesOf({ lotFolder: linked.lotFolder })).toEqual(
			ownCommitLinesFor([linked.repository.tip]),
		)
	})
})
