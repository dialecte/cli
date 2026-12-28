/**
 * `worktree prune --json`: a worktree kept by the process rule or by one of the first keep rules names the kind of its
 * keep beside its line. Each case leaves one reason to keep a merged worktree.
 */
import { appendFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { landingRepositoryOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import { HOOKS_TREE } from '../../test/mutation-hooks.constants.ts'
import { temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { worktreePruneJsonItemsOf } from '../../test/worktree-prune-items.ts'
import { handoverLockPath } from '../lib/handover/handover-lock.ts'
import { startRun } from '../lib/mutation/run-store.ts'
import { shellQuote } from '../lib/shell-quote.ts'

import { describe, expect, it } from 'vitest'

import type { LandingRepository } from '../../test/landing-repository.types.ts'
import type { ProcessFolder } from '../lib/worktree/worktree.types.ts'

/** The pid of the process a case says works in a worktree. */
const AGENT_PID = 4242

/** Why the processes are not known, as a lister answers it. */
const PROCESSES_UNKNOWN = 'the processes cannot be listed: lsof failed'

/** The lot's worktree merged on origin, clean: nothing keeps it until a case adds its reason. */
function mergedRepository(): LandingRepository {
	const repository = landingRepositoryOf()
	mergeOnOrigin({ repository, how: 'fast-forward' })
	return repository
}

/** What a case arranged: the repository, the line its worktree is kept with and the processes a lister answers. */
function arranged(params: {
	repository: LandingRepository
	reason: string
	processes: ProcessFolder[] | string
}): { repository: LandingRepository; kept: string; processes: ProcessFolder[] | string } {
	const { repository, reason, processes } = params
	return { repository, kept: `${repository.branch}: ${reason}`, processes }
}

function processInTheWorktree() {
	const repository = mergedRepository()
	return arranged({
		repository,
		reason: `a process works in it: pid ${AGENT_PID}`,
		processes: [{ pid: AGENT_PID, folder: realpathSync(repository.worktree) }],
	})
}

function processesNotListed() {
	return arranged({
		repository: mergedRepository(),
		reason: PROCESSES_UNKNOWN,
		processes: PROCESSES_UNKNOWN,
	})
}

function linkToTheWorktree() {
	const repository = mergedRepository()
	const link = join(dirname(repository.root), 'alias')
	symlinkSync(repository.worktree, link)
	return arranged({ repository, reason: `the link ${link} points to it`, processes: [] })
}

function runningMutationRun() {
	const repository = mergedRepository()
	const run = startRun({
		root: repository.worktree,
		pid: process.pid,
		lot: repository.branch,
		tree: HOOKS_TREE,
		mode: 'changed',
	})
	return arranged({
		repository,
		reason: `mutation run ${run.runId} still running (pid ${process.pid})`,
		processes: [],
	})
}

/** The hand-over lock stands in the worktree's git folder. */
function handoverInTheWorktree() {
	const repository = mergedRepository()
	writeFileSync(handoverLockPath(repository.worktree), '')
	return arranged({ repository, reason: 'a hand-over is pending in it', processes: [] })
}

function uncommittedFile() {
	const repository = mergedRepository()
	writeFileSync(join(repository.worktree, 'note.md'), 'not committed\n')
	return arranged({ repository, reason: 'uncommitted changes', processes: [] })
}

/** A merged worktree holding the copy of a skill a sync left, edited since, with the manifest that lists it. */
function mergedWithEditedCopy(): LandingRepository {
	const repository = mergedRepository()
	appendFileSync(join(repository.root, '.git', 'info', 'exclude'), '.claude/\n')
	writeFiles({
		root: repository.worktree,
		files: {
			'.claude/skills/.dialecte-skills.json': '{ "installed": ["extra"] }\n',
			'.claude/skills/extra/.dialecte-skill': 'a\n',
			'.claude/skills/extra/SKILL.md': 'edited\n',
		},
	})
	return repository
}

function prunePlanOf(repository: LandingRepository) {
	return worktreePruneJsonItemsOf({
		workspace: dirname(repository.root),
		scratchRoot: temporaryFolder('dialecte-scratch-root-'),
		listProcesses: function none() {
			return []
		},
	})
}

describe(
	'worktree prune --json: what a skills sync wrote in a worktree',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a synced skill copy edited since -> the worktree offered for removal', async () => {
			const repository = mergedWithEditedCopy()
			const { root, worktree, branch } = repository

			const items = await prunePlanOf(repository)

			expect(items).toEqual([
				{
					kind: 'worktree',
					name: worktree,
					branch,
					command: `cd ${shellQuote(root)} && git worktree remove ${shellQuote(worktree)}`,
				},
				{
					kind: 'branch',
					name: branch,
					command: `cd ${shellQuote(root)} && git branch -d ${shellQuote(branch)}`,
				},
			])
		})

		it('a file no manifest lists beside a synced skill copy -> kept, that file alone named', async () => {
			const repository = mergedWithEditedCopy()
			const { worktree, branch } = repository
			writeFiles({ root: worktree, files: { '.claude/skills/notes.md': 'mine\n' } })

			const items = await prunePlanOf(repository)

			expect(items).toEqual([
				{
					kind: 'worktree',
					name: worktree,
					branch,
					kept: `${branch}: ignored files git worktree remove would delete: .claude/skills/notes.md`,
					keepKind: 'files',
				},
			])
		})
	},
)

describe(
	'worktree prune --json: the kind of a keep by the process rule and the first rules',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{
				name: 'a process working in it -> inUse',
				arrange: processInTheWorktree,
				keepKind: 'inUse',
			},
			{
				name: 'processes that cannot be listed -> processesUnknown',
				arrange: processesNotListed,
				keepKind: 'processesUnknown',
			},
			{ name: 'a link reaching it -> link', arrange: linkToTheWorktree, keepKind: 'link' },
			{
				name: 'a mutation run still running from it -> inUse',
				arrange: runningMutationRun,
				keepKind: 'inUse',
			},
			{
				name: 'a pending hand-over in it -> handover',
				arrange: handoverInTheWorktree,
				keepKind: 'handover',
			},
			{ name: 'uncommitted changes -> dirty', arrange: uncommittedFile, keepKind: 'dirty' },
		])('$name', async ({ arrange, keepKind }) => {
			const { repository, kept, processes } = arrange()
			const { root, worktree, branch } = repository

			const items = await worktreePruneJsonItemsOf({
				workspace: dirname(root),
				scratchRoot: temporaryFolder('dialecte-scratch-root-'),
				listProcesses: function listed() {
					return processes
				},
			})

			expect(items).toEqual([{ kind: 'worktree', name: worktree, branch, kept, keepKind }])
		})
	},
)
