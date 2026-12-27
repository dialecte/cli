/** `programFingerprintOf`: what git and npm load in a worktree, as one map of names and digests. */
import { chmodSync, mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { git } from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	appendRepositoryConfig,
	createProgramRepository,
	makePipe,
	replaceInRepositoryConfig,
	repointLink,
	setConfig,
	temporaryVolumeFoldsCase,
	writeFileAt,
	writeHuskyLayout,
} from './__tests__/fingerprint-kit.ts'
import { readAround } from './__tests__/fingerprint-read-kit.ts'
import { programFingerprintOf } from './program-fingerprint.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Repository = ReturnType<typeof createProgramRepository>

type ChangeCase = {
	/** What the repository holds before the first reading. */
	prepare?: (repository: Repository) => void
	change: (repository: Repository) => void
	names: string[]
}

const HOOK_TEXT = '#!/bin/sh\nexit 0\n'
const OTHER_TEXT = '#!/bin/sh\nexit 1\n'

function hookFile(params: { repository: Repository; name: string }): string {
	return join(params.repository.root, '.git', 'hooks', params.name)
}

function writePreCommit(repository: Repository): void {
	writeFileAt({ file: hookFile({ repository, name: 'pre-commit' }), text: HOOK_TEXT })
}

function rewritePreCommit(repository: Repository): void {
	writeFileAt({ file: hookFile({ repository, name: 'pre-commit' }), text: OTHER_TEXT })
}

function set(params: { key: string; value: string }) {
	return function setKey({ root }: Repository): void {
		setConfig({ root, ...params })
	}
}

function append(lines: string) {
	return function appendLines({ root }: Repository): void {
		appendRepositoryConfig({ root, lines })
	}
}

function writeInRoot(params: { path: string; text: string }) {
	return function writeFile({ root }: Repository): void {
		writeFileAt({ file: join(root, params.path), text: params.text })
	}
}

function husky({ root }: Repository): void {
	writeHuskyLayout({ root })
}

/** `GIT_CONFIG` names a file of the test's own holding `text`. */
function nameOtherConfig(params: { repository: Repository; text: string }): void {
	const file = join(params.repository.outside, 'other-config')
	writeFileAt({ file, text: params.text })
	vi.stubEnv('GIT_CONFIG', file)
}

const SETTING_CASES: Record<string, ChangeCase> = {
	'F1: nothing changes → no name differs': { change: () => undefined, names: [] },
	'F2: a repository setting added → its name': {
		change: set({ key: 'core.fsmonitor', value: 'x' }),
		names: ['git setting core.fsmonitor'],
	},
	'F3: a user setting added → its name': {
		change: ({ root }) =>
			void git({ root, args: ['config', '--global', 'core.sshCommand', 'other-ssh'] }),
		names: ['git setting core.sshcommand'],
	},
	'F4: a setting appended by hand in another case → its name in lower case': {
		change: append('[CORE]\n\tFsMonitor = x\n'),
		names: ['git setting core.fsmonitor'],
	},
	'F5: a conditional include that does not apply → its path line is named': {
		change: set({ key: 'includeIf.gitdir:/nowhere/.path', value: '/nowhere/config' }),
		names: ['git setting includeif.*.path'],
	},
	'F6: a file already included gains a setting → that setting': {
		prepare: ({ root, outside }) => {
			const file = join(outside, 'included')
			writeFileAt({ file, text: '' })
			setConfig({ root, key: 'include.path', value: file })
		},
		change: ({ outside }) =>
			writeFileAt({ file: join(outside, 'included'), text: '[alias]\n\tst = !x\n' }),
		names: ['git setting alias.st'],
	},
	'F7b: two settings under one printed name, one rewritten → that name': {
		prepare: ({ root }) => {
			setConfig({ root, key: 'url.https://a.example/.insteadof', value: 'a:' })
			setConfig({ root, key: 'url.https://b.example/.insteadof', value: 'b:' })
		},
		change: set({ key: 'url.https://a.example/.insteadof', value: 'c:' }),
		names: ['git setting url.*.insteadof'],
	},
	'F7c: only the URL in a key rewritten → that name': {
		prepare: set({ key: 'url.https://a.example/.insteadof', value: 'a:' }),
		change: ({ root }) =>
			replaceInRepositoryConfig({ root, from: '//a.example/', to: '//c.example/' }),
		names: ['git setting url.*.insteadof'],
	},
	'F8: a second value for a key → its name': {
		prepare: set({ key: 'credential.helper', value: 'one' }),
		change: ({ root }) => void git({ root, args: ['config', '--add', 'credential.helper', 'two'] }),
		names: ['git setting credential.helper'],
	},
	'F9: a key with no value gets an empty one → its name': {
		prepare: append('[alias]\n\tx\n'),
		change: ({ root }) => replaceInRepositoryConfig({ root, from: '\tx\n', to: '\tx = \n' }),
		names: ['git setting alias.x'],
	},
	'F9b: the second line of a two-line value rewritten → its name': {
		prepare: set({ key: 'alias.x', value: '!f\none' }),
		change: set({ key: 'alias.x', value: '!f\ntwo' }),
		names: ['git setting alias.x'],
	},
	"F10a: another branch's remote → no name": {
		change: set({ key: 'branch.feat/X.remote', value: 'origin' }),
		names: [],
	},
	"F10b: another branch's merge ref → no name": {
		change: set({ key: 'branch.feat/X.merge', value: 'refs/heads/x' }),
		names: [],
	},
	"F10c: another branch's rebase → no name": {
		change: set({ key: 'branch.feat/X.rebase', value: 'true' }),
		names: [],
	},
	"F10d: another branch's editor merge base → no name": {
		change: set({ key: 'branch.feat/X.vscode-merge-base', value: 'origin/main' }),
		names: [],
	},
	"F10e: another branch's host merge base → no name": {
		change: set({ key: 'branch.feat/X.gh-merge-base', value: 'main' }),
		names: [],
	},
	"F11: a branch's merge options → its name": {
		change: set({ key: 'branch.b.mergeoptions', value: '-s x' }),
		names: ['git setting branch.b.mergeoptions'],
	},
	'F12: GIT_CONFIG names another file, a repository setting added → still named': {
		prepare: (repository) => nameOtherConfig({ repository, text: '' }),
		change: append('[core]\n\tfsmonitor = x\n'),
		names: ['git setting core.fsmonitor'],
	},
}

const HOOK_CASES: Record<string, ChangeCase> = {
	'F12b: GIT_CONFIG names another hooks path, the real hook rewritten → that hook': {
		prepare: (repository) => {
			writePreCommit(repository)
			const elsewhere = join(repository.outside, 'elsewhere')
			mkdirSync(elsewhere)
			nameOtherConfig({ repository, text: `[core]\n\thooksPath = ${elsewhere}\n` })
		},
		change: rewritePreCommit,
		names: ['hook pre-commit'],
	},
	'F13: a hook with other bytes → that hook': {
		prepare: writePreCommit,
		change: rewritePreCommit,
		names: ['hook pre-commit'],
	},
	'F14: a hook made executable, same bytes → that hook': {
		prepare: writePreCommit,
		change: (repository) => chmodSync(hookFile({ repository, name: 'pre-commit' }), 0o755),
		names: ['hook pre-commit'],
	},
	'F15: a new hook → that hook': {
		change: writeInRoot({ path: '.git/hooks/pre-push', text: HOOK_TEXT }),
		names: ['hook pre-push'],
	},
	'F15b: a file in a folder of the hooks folder rewritten → its path': {
		prepare: writeInRoot({ path: '.git/hooks/lib/common.sh', text: HOOK_TEXT }),
		change: writeInRoot({ path: '.git/hooks/lib/common.sh', text: OTHER_TEXT }),
		names: ['hook lib/common.sh'],
	},
	'F16: the file a linked hook leads to, outside the folder, rewritten → that hook': {
		prepare: (repository) => {
			const target = join(repository.outside, 'real-hook')
			writeFileAt({ file: target, text: HOOK_TEXT })
			symlinkSync(target, hookFile({ repository, name: 'pre-commit' }))
		},
		change: ({ outside }) => writeFileAt({ file: join(outside, 'real-hook'), text: OTHER_TEXT }),
		names: ['hook pre-commit'],
	},
	'F16b: a linked hook repointed to an identical file → that hook': {
		prepare: (repository) => {
			const { outside } = repository
			for (const name of ['first', 'second'])
				writeFileAt({ file: join(outside, name), text: HOOK_TEXT, mode: 0o755 })
			symlinkSync(join(outside, 'first'), hookFile({ repository, name: 'pre-commit' }))
		},
		change: (repository) =>
			repointLink({
				link: hookFile({ repository, name: 'pre-commit' }),
				target: join(repository.outside, 'second'),
			}),
		names: ['hook pre-commit'],
	},
	'F18: a write through a second link to the hooks folder → that hook': {
		prepare: (repository) => {
			writePreCommit(repository)
			symlinkSync(join(repository.root, '.git', 'hooks'), join(repository.outside, 'second'))
		},
		change: ({ outside }) =>
			writeFileAt({ file: join(outside, 'second', 'pre-commit'), text: OTHER_TEXT }),
		names: ['hook pre-commit'],
	},
	"F20: husky's layout, a script a wrapper runs created → that script": {
		prepare: husky,
		change: writeInRoot({ path: '.husky/pre-push', text: 'npm test\n' }),
		names: ['hook script pre-push'],
	},
	"F20b: husky's layout, a script a wrapper runs rewritten → that script": {
		prepare: (repository) => {
			husky(repository)
			writeInRoot({ path: '.husky/pre-commit', text: 'npm test\n' })(repository)
		},
		change: writeInRoot({ path: '.husky/pre-commit', text: 'true\n' }),
		names: ['hook script pre-commit'],
	},
	"F21: husky's layout, a file no wrapper runs created → no name": {
		prepare: husky,
		change: writeInRoot({ path: '.husky/notes.md', text: 'notes\n' }),
		names: [],
	},
	'F22a: .npmrc created → .npmrc': {
		change: writeInRoot({ path: '.npmrc', text: 'ignore-scripts=false\n' }),
		names: ['.npmrc'],
	},
	'F22b: .npmrc with other bytes → .npmrc': {
		prepare: writeInRoot({ path: '.npmrc', text: 'ignore-scripts=true\n' }),
		change: writeInRoot({ path: '.npmrc', text: 'ignore-scripts=false\n' }),
		names: ['.npmrc'],
	},
	'F22c: the file a linked .npmrc leads to rewritten → .npmrc': {
		prepare: ({ root, outside }) => {
			const target = join(outside, 'npmrc')
			writeFileAt({ file: target, text: 'ignore-scripts=true\n' })
			symlinkSync(target, join(root, '.npmrc'))
		},
		change: ({ outside }) =>
			writeFileAt({ file: join(outside, 'npmrc'), text: 'ignore-scripts=false\n' }),
		names: ['.npmrc'],
	},
	'F23: a missing hooks folder created, empty → the hooks folder': {
		prepare: set({ key: 'core.hooksPath', value: '.githooks' }),
		change: ({ root }) => void mkdirSync(join(root, '.githooks')),
		names: ['hooks folder'],
	},
}

function nothing(): void {}

/** The repository of a row, holding what the row prepares, and the change the row makes. */
function prepared(testCase: ChangeCase): { worktree: string; change: () => void } {
	const repository = createProgramRepository()
	testCase.prepare?.(repository)
	return { worktree: repository.root, change: () => testCase.change(repository) }
}

describe('programFingerprintOf', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, function fingerprint() {
	it.each(Object.entries({ ...SETTING_CASES, ...HOOK_CASES }))(
		'%s',
		function namesTheChange(_name, testCase) {
			const row = prepared(testCase)

			expect(readAround(row).names).toEqual(testCase.names)
		},
	)

	it('F7: a URL holding a token → named without it, no value in the map', function hidesValues() {
		const { root } = createProgramRepository()
		function change(): void {
			setConfig({
				root,
				key: 'url.https://s3cr3t-token@host.example/.insteadof',
				value: 'private-alias:',
			})
		}

		expect(readAround({ worktree: root, change })).toEqual({
			names: ['git setting url.*.insteadof'],
			keys: expect.any(Array),
			text: expect.not.stringMatching(/s3cr3t-token|private-alias/),
			allDigests: true,
		})
	})

	it('F17: the link to the hooks folder repointed to an identical copy → the folder', function repoints() {
		const { root, outside } = createProgramRepository()
		for (const copy of ['first', 'second'])
			writeFileAt({ file: join(outside, copy, 'pre-commit'), text: HOOK_TEXT })
		const link = join(outside, 'link')
		symlinkSync(join(outside, 'first'), link)
		setConfig({ root, key: 'core.hooksPath', value: link })
		function change(): void {
			repointLink({ link, target: join(outside, 'second') })
		}

		expect(readAround({ worktree: root, change }).names).toContain('hooks folder')
	})

	it.runIf(temporaryVolumeFoldsCase())(
		"F19: a write to the husky wrapper in another case → that wrapper's name",
		function writesInAnotherCase() {
			const row = prepared({
				prepare: husky,
				change: writeInRoot({ path: '.HUSKY/_/pre-commit', text: OTHER_TEXT }),
				names: ['hook pre-commit'],
			})

			expect(readAround(row).names).toEqual(['hook pre-commit'])
		},
	)

	it("F24: the worktree's .git file pointed at another git folder → its settings", function repointsGit() {
		const { root, outside } = createProgramRepository()
		const worktree = join(outside, 'linked')
		git({ root, args: ['worktree', 'add', '-q', '-b', 'linked', worktree] })
		const other = createProgramRepository().root
		setConfig({ root: other, key: 'core.fsmonitor', value: 'x' })
		function change(): void {
			writeFileAt({ file: join(worktree, '.git'), text: `gitdir: ${join(other, '.git')}\n` })
		}

		expect(readAround({ worktree, change }).names).toContain('git setting core.fsmonitor')
	})

	it('F25a: a link in the hooks folder to that folder → recorded, never walked again', function loops() {
		const { root } = createProgramRepository()
		const hooks = join(root, '.git', 'hooks')
		symlinkSync(hooks, join(hooks, 'loop'))

		expect(readAround({ worktree: root, change: nothing })).toMatchObject({
			names: [],
			keys: expect.not.arrayContaining([expect.stringMatching(/^hook loop\//)]),
		})
		expect(readAround({ worktree: root, change: nothing }).keys).toContain('hook loop')
	})

	it.skipIf(process.platform === 'win32')(
		'F25b: a pipe in the hooks folder → recorded, never opened',
		function readsNoPipe() {
			const { root } = createProgramRepository()
			makePipe(join(root, '.git', 'hooks', 'pipe'))

			expect(readAround({ worktree: root, change: nothing })).toMatchObject({
				names: [],
				keys: expect.arrayContaining(['hook pipe']),
			})
		},
	)

	it('F26: a config line git cannot parse → throws', function refusesBadConfig() {
		const { root } = createProgramRepository()
		appendRepositoryConfig({ root, lines: '[core\n' })

		expect(() => programFingerprintOf({ worktree: root })).toThrow(/bad config/)
	})

	it('F27: 2,001 files in the hooks folder → throws', function refusesPastTheBound() {
		const { root, outside } = createProgramRepository()
		const hooks = join(outside, 'many')
		for (let index = 0; index <= 2000; index += 1)
			writeFileAt({ file: join(hooks, `file-${index}`), text: '' })
		setConfig({ root, key: 'core.hooksPath', value: hooks })

		expect(() => programFingerprintOf({ worktree: root })).toThrow(/2[ ,]?000/)
	})
})
