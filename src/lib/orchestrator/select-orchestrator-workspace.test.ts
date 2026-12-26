import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { git, initializeRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { runOrchestrate } from '../../commands/orchestrate.ts'
import { orchestratorPaths } from './orchestrator-paths.ts'
import { selectOrchestratorWorkspace } from './select-orchestrator-workspace.ts'

import { describe, expect, it } from 'vitest'

type Layout = { cwd: string; home: string; expected: string | undefined }

/** A fresh folder by its real path; `home` of a case that is not about home is beside it. */
function freshRoot(): { root: string; home: string } {
	const root = realpathSync(temporaryFolder('dialecte-select-workspace-'))
	return { root, home: folder(root, 'elsewhere/home') }
}

function folder(...segments: string[]): string {
	const path = join(...segments)
	mkdirSync(path, { recursive: true })
	return path
}

function repository(...segments: string[]): string {
	return initializeRepository({ root: join(...segments) })
}

function worktree(params: { of: string; at: string }): string {
	mkdirSync(dirname(params.at), { recursive: true })
	git({ root: params.of, args: ['worktree', 'add', '-q', '--detach', params.at] })
	return params.at
}

function link(params: { to: string; at: string }): string {
	symlinkSync(params.to, params.at)
	return params.at
}

/** `ws/super` holding the submodule `lib`; returns the submodule folder. */
function submodule(root: string): string {
	const source = repository(root, 'source')
	const superproject = repository(root, 'ws', 'super')
	git({
		root: superproject,
		args: ['-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', source, 'lib'],
	})
	return join(superproject, 'lib')
}

describe('selectOrchestratorWorkspace, from a repository', function fromARepository() {
	const CASES: Record<string, () => Layout> = {
		'a repository below a marker two levels up -> the marker folder, not the parent':
			function markerAboveParent() {
				const { root, home } = freshRoot()
				folder(root, 'ws', '_commit-plan')
				const cwd = repository(root, 'ws', 'group', 'repo')
				return { cwd, home, expected: join(root, 'ws') }
			},
		'a worktree under .worktrees/ -> the workspace': function worktreeUnderMarker() {
			const { root, home } = freshRoot()
			const main = repository(root, 'ws', 'repo')
			const cwd = worktree({ of: main, at: join(root, 'ws', '.worktrees', 'lot') })
			return { cwd, home, expected: join(root, 'ws') }
		},
		'a worktree outside the workspace, below another marker -> the workspace of its main checkout':
			function worktreeOutside() {
				const { root, home } = freshRoot()
				const main = repository(root, 'ws', 'repo')
				folder(root, 'other', '_commit-plan')
				const cwd = worktree({ of: main, at: join(root, 'other', 'lot') })
				return { cwd, home, expected: join(root, 'ws') }
			},
		'a marker checked out inside a worktree -> ignored': function markerInWorktree() {
			const { root, home } = freshRoot()
			const main = repository(root, 'ws', 'repo')
			const cwd = worktree({ of: main, at: join(root, 'other', 'lot') })
			folder(cwd, '_commit-plan')
			return { cwd, home, expected: join(root, 'ws') }
		},
		'a repository subfolder, no marker anywhere -> the parent of the repository':
			function subfolderNoMarker() {
				const { root, home } = freshRoot()
				const main = repository(root, 'ws', 'repo')
				return { cwd: folder(main, 'src', 'deep'), home, expected: join(root, 'ws') }
			},
		'a repository carrying its own marker -> its parent': function ownMarker() {
			const { root, home } = freshRoot()
			const cwd = repository(root, 'ws', 'repo')
			folder(cwd, '_commit-plan')
			return { cwd, home, expected: join(root, 'ws') }
		},
		'the parent of a repository carrying its own marker -> the parent': function fromParent() {
			const { root, home } = freshRoot()
			folder(repository(root, 'ws', 'repo'), '_commit-plan')
			return { cwd: join(root, 'ws'), home, expected: join(root, 'ws') }
		},
		'a sibling of a repository carrying its own marker -> the parent': function fromSibling() {
			const { root, home } = freshRoot()
			folder(repository(root, 'ws', 'repo'), '_commit-plan')
			const cwd = repository(root, 'ws', 'sibling')
			return { cwd, home, expected: join(root, 'ws') }
		},
		'a repository subfolder holding a clone -> the same as the repository':
			function subfolderHoldingClone() {
				const { root, home } = freshRoot()
				const main = repository(root, 'ws', 'repo')
				repository(main, 'vendor', 'clone')
				return { cwd: join(main, 'vendor'), home, expected: join(root, 'ws') }
			},
		'a link to a repository subfolder -> the workspace of the real repository':
			function linkedSubfolder() {
				const { root, home } = freshRoot()
				const main = repository(root, 'ws', 'repo')
				const cwd = link({ to: folder(main, 'src'), at: join(folder(root, 'links'), 'src') })
				return { cwd, home, expected: join(root, 'ws') }
			},
		'a submodule below a superproject with a marker -> the superproject':
			function submoduleBelowMarker() {
				const { root, home } = freshRoot()
				const cwd = submodule(root)
				folder(root, 'ws', 'super', '_commit-plan')
				return { cwd, home, expected: join(root, 'ws', 'super') }
			},
		'a submodule holding no repository, no marker -> no workspace': function bareSubmodule() {
			const { root, home } = freshRoot()
			return { cwd: submodule(root), home, expected: undefined }
		},
	}

	it.each(Object.entries(CASES))('%s', function checksSelection(_title, layout) {
		const { cwd, home, expected } = layout()

		expect(selectOrchestratorWorkspace({ cwd, home })).toBe(expected)
	})
})

describe('selectOrchestratorWorkspace, from a folder in no repository', function fromAFolder() {
	const CASES: Record<string, () => Layout> = {
		'a folder of repositories, no marker -> itself': function folderOfRepositories() {
			const { root, home } = freshRoot()
			repository(root, 'ws', 'repo')
			return { cwd: join(root, 'ws'), home, expected: join(root, 'ws') }
		},
		'a folder below a marker -> the marker folder': function belowMarker() {
			const { root, home } = freshRoot()
			folder(root, 'ws', '.worktrees')
			return { cwd: folder(root, 'ws', 'notes'), home, expected: join(root, 'ws') }
		},
		'a folder of repositories below a marker -> the marker folder': function markerBeatsHolding() {
			const { root, home } = freshRoot()
			folder(root, 'ws', '_commit-plan')
			repository(root, 'ws', 'group', 'repo')
			return { cwd: join(root, 'ws', 'group'), home, expected: join(root, 'ws') }
		},
		'a link to a marked folder -> its real path': function linkedWorkspace() {
			const { root, home } = freshRoot()
			folder(root, 'ws', '_commit-plan')
			const cwd = link({ to: join(root, 'ws'), at: join(root, 'linked') })
			return { cwd, home, expected: join(root, 'ws') }
		},
		'no marker and no repository -> no workspace': function nothing() {
			const { root, home } = freshRoot()
			return { cwd: folder(root, 'ws', 'notes'), home, expected: undefined }
		},
		'a folder holding only a linked worktree -> no workspace': function onlyAWorktree() {
			const { root, home } = freshRoot()
			worktree({ of: repository(root, 'ws', 'repo'), at: join(root, 'other', 'lot') })
			return { cwd: join(root, 'other'), home, expected: undefined }
		},
	}

	it.each(Object.entries(CASES))('%s', function checksSelection(_title, layout) {
		const { cwd, home, expected } = layout()

		expect(selectOrchestratorWorkspace({ cwd, home })).toBe(expected)
	})
})

describe('selectOrchestratorWorkspace, around home', function aroundHome() {
	const CASES: Record<string, () => Layout> = {
		'home holding repositories -> no workspace': function atHome() {
			const { root } = freshRoot()
			repository(root, 'home', 'repo')
			return { cwd: join(root, 'home'), home: join(root, 'home'), expected: undefined }
		},
		'a folder above home holding repositories -> no workspace': function aboveHome() {
			const { root } = freshRoot()
			repository(root, 'users', 'repo')
			const home = folder(root, 'users', 'home')
			return { cwd: join(root, 'users'), home, expected: undefined }
		},
		'a repository directly in home -> no workspace': function repositoryInHome() {
			const { root } = freshRoot()
			const cwd = repository(root, 'home', 'repo')
			return { cwd, home: join(root, 'home'), expected: undefined }
		},
		'home given as a link, asked from its real folder -> no workspace': function linkedHome() {
			const { root } = freshRoot()
			repository(root, 'home', 'repo')
			const home = link({ to: join(root, 'home'), at: join(root, 'linked-home') })
			return { cwd: join(root, 'home'), home, expected: undefined }
		},
		'a repository in a linked home -> no workspace': function repositoryInLinkedHome() {
			const { root } = freshRoot()
			const cwd = repository(root, 'home', 'repo')
			const home = link({ to: join(root, 'home'), at: join(root, 'linked-home') })
			return { cwd, home, expected: undefined }
		},
		'below a repository at home, a folder of repositories -> that folder':
			function homeIsARepository() {
				const { root } = freshRoot()
				const home = repository(root, 'home')
				repository(home, 'projects', 'repo')
				return { cwd: join(home, 'projects'), home, expected: join(home, 'projects') }
			},
		'below a repository above home, a folder of repositories -> that folder':
			function repositoryAboveHome() {
				const { root } = freshRoot()
				const above = repository(root, 'users')
				const home = folder(above, 'home')
				repository(home, 'projects', 'repo')
				return { cwd: join(home, 'projects'), home, expected: join(home, 'projects') }
			},
		'a marker at home, a repository two levels below -> no workspace, never its parent':
			function markerAtHomeRepository() {
				const { root } = freshRoot()
				folder(root, 'home', '_commit-plan')
				const cwd = repository(root, 'home', 'ws', 'repo')
				return { cwd, home: join(root, 'home'), expected: undefined }
			},
		'a marker at home, a folder of repositories below -> no workspace':
			function markerAtHomeFolder() {
				const { root } = freshRoot()
				folder(root, 'home', '.worktrees')
				repository(root, 'home', 'ws', 'repo')
				return { cwd: join(root, 'home', 'ws'), home: join(root, 'home'), expected: undefined }
			},
	}

	it.each(Object.entries(CASES))('%s', function checksSelection(_title, layout) {
		const { cwd, home, expected } = layout()

		expect(selectOrchestratorWorkspace({ cwd, home })).toBe(expected)
	})
})

type StatusCase = { cwd: string; home: string; argv?: readonly string[]; workspace: string }

/** The workspace root `status --json` answers, run with a state home outside every case folder. */
function statusRoot(params: Omit<StatusCase, 'workspace'>): { exitCode: number; root: string } {
	const result = runOrchestrate({
		cwd: params.cwd,
		argv: ['status', '--json', ...(params.argv ?? [])],
		environment: { XDG_STATE_HOME: temporaryFolder('dialecte-select-state-') },
		home: params.home,
	})
	const document = JSON.parse(result.output) as { workspace: { root: string } }
	return { exitCode: result.exitCode, root: document.workspace.root }
}

/** `status` of a workspace holding a state, asked from `cwd`. */
function storedStatus(params: { workspace: string; cwd: string; home: string }) {
	const environment = { XDG_STATE_HOME: temporaryFolder('dialecte-select-state-') }
	const paths = orchestratorPaths({ ...params, environment })
	mkdirSync(paths.folder, { recursive: true })
	writeFileSync(
		paths.state,
		JSON.stringify({
			schema: 1,
			workspace: paths.workspace,
			updatedAt: '2026-12-26T10:00:00.000Z',
			lanes: [],
			lots: [],
			runs: [],
			runners: [],
			held: [],
			waitingOnYou: [],
			prs: [],
			next: [],
			seen: [],
		}),
	)
	const result = runOrchestrate({
		cwd: params.cwd,
		argv: ['status', '--json'],
		environment,
		home: params.home,
	})
	const document = JSON.parse(result.output) as { outcome: string; workspace: { root: string } }
	return { exitCode: result.exitCode, outcome: document.outcome, root: document.workspace.root }
}

describe('runOrchestrate status, the selected workspace', function statusWorkspace() {
	const STORED_CASES: Record<string, () => { cwd: string; home: string; workspace: string }> = {
		'from a repository folder -> the state of its workspace': function fromRepository() {
			const { root, home } = freshRoot()
			const cwd = folder(repository(root, 'ws', 'repo'), 'src')
			return { cwd, home, workspace: join(root, 'ws') }
		},
		'from a worktree -> the state of the workspace of its repository': function fromWorktree() {
			const { root, home } = freshRoot()
			const main = repository(root, 'ws', 'repo')
			const cwd = worktree({ of: main, at: join(root, 'other', 'lot') })
			return { cwd, home, workspace: join(root, 'ws') }
		},
	}

	it.each(Object.entries(STORED_CASES))('%s', function checksStored(_title, layout) {
		const testCase = layout()

		expect(storedStatus(testCase)).toEqual({
			exitCode: 0,
			outcome: 'present',
			root: testCase.workspace,
		})
	})

	const CASES: Record<string, () => StatusCase> = {
		'--workspace naming a repository -> that repository, nothing inferred': function explicit() {
			const { root, home } = freshRoot()
			const main = repository(root, 'ws', 'repo')
			return { cwd: main, home, argv: ['--workspace', main], workspace: main }
		},
		'--workspace naming home -> home, as given': function explicitHome() {
			const { root } = freshRoot()
			const cwd = repository(root, 'home', 'repo')
			const home = join(root, 'home')
			return { cwd, home, argv: ['--workspace', home], workspace: home }
		},
		'nothing to infer -> the current folder': function nothingInferred() {
			const { root, home } = freshRoot()
			const cwd = folder(root, 'ws', 'notes')
			return { cwd, home, workspace: cwd }
		},
		'the inferred folder would be home -> the current folder': function inferredIsHome() {
			const { root } = freshRoot()
			const cwd = repository(root, 'home', 'repo')
			return { cwd, home: join(root, 'home'), workspace: cwd }
		},
	}

	it.each(Object.entries(CASES))('%s', function checksSelected(_title, layout) {
		const testCase = layout()

		expect(statusRoot(testCase)).toEqual({ exitCode: 1, root: testCase.workspace })
	})
})
