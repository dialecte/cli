/** Which cli is foreign to the project of the folder it runs in: its npx cache or a parent folder's install. */
import { existsSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { foreignCliAnswerOf } from './foreign-cli.ts'

import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

const BIN = 'node_modules/.bin/dialecte'
const CACHE = 'home/.npm/_npx/ab12'
const DEPENDS = { 'package.json': JSON.stringify({ dependencies: { '@dialecte/cli': '1' } }) }
const DEV_DEPENDS = {
	'package.json': JSON.stringify({ devDependencies: { '@dialecte/cli': '1' } }),
}

/** The folder of one case; every path of a row is under it. */
let base: string

beforeEach(() => {
	base = realpathSync(temporaryFolder('dialecte-cli-foreign-'))
})

/** The question `command` (`doctor` by default) asks in `cwd` when started by `invoked`, which resolves to `real`. */
function started(params: {
	command?: string
	argv?: string[]
	cwd: string
	invoked: string
	real?: string
}) {
	const invokedPath = join(base, params.invoked)
	return {
		command: params.command ?? 'doctor',
		argv: params.argv ?? [],
		cwd: join(base, params.cwd),
		running: {
			version: '1.0.0',
			invokedPath,
			realPath: params.real === undefined ? invokedPath : join(base, params.real),
		},
	}
}

function repository(params: { path: string; files?: Record<string, string> }): void {
	initializeRepository({ root: join(base, params.path), files: params.files ?? DEPENDS })
}

/** A folder in no work tree. */
function folder(params: { path: string; files?: Record<string, string> }): void {
	writeFiles({ root: join(base, params.path), files: params.files ?? DEPENDS })
}

/** `path` under the case's folder is a link to the folder `to`. */
function link(params: { path: string; to: string }): void {
	mkdirSync(dirname(join(base, params.path)), { recursive: true })
	symlinkSync(join(base, params.to), join(base, params.path), 'junction')
}

/** The cli installed in the `node_modules` of `at`: its file. */
function installed(at: string): string {
	const file = `${at}/node_modules/@dialecte/cli/dist/cli.js`
	writeFiles({ root: base, files: { [file]: '' } })
	return file
}

/** A submodule `app/sub` of the repository `app`; both depend on the cli. */
function submodule(): void {
	repository({ path: 'lib' })
	repository({ path: 'app' })
	const args = ['-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', join(base, 'lib')]
	git({ root: join(base, 'app'), args: [...args, 'sub'] })
}

function worktree(params: { of: string; path: string }): void {
	git({ root: join(base, params.of), args: ['worktree', 'add', '-q', params.path] })
}

function refusal(params: { command?: string; started: string; place: string; root: string }) {
	const command = params.command ?? 'doctor'
	const root = join(base, params.root)
	return {
		stream: 'stderr',
		line: `${command}: this cli was started from ${params.started}, ${params.place}, and ${root} installs its own: run npm install in ${root}, then npx --no-install dialecte ${command} …; nothing done`,
		exitCode: 2,
	}
}

/** `cwd`, a package of its own, run by the install of `holder`: refused as above the repository. */
function expectRefusedAbove(params: { cwd: string; holder: string }): void {
	const invoked = `${params.holder}/${BIN}`
	const above = { started: join(base, invoked), place: 'above the repository', root: params.cwd }
	expect(foreignCliAnswerOf(started({ cwd: params.cwd, invoked }))).toEqual(refusal(above))
}

describe('foreignCliAnswerOf: a foreign cli', () => {
	it('started from the npx cache, in a work tree, a folder below the package → refused, the line whole', () => {
		repository({ path: 'repo', files: { ...DEPENDS, 'src/a.ts': '' } })

		expect(foreignCliAnswerOf(started({ cwd: 'repo/src', invoked: `${CACHE}/${BIN}` }))).toEqual(
			refusal({ started: join(base, CACHE, BIN), place: 'in the npx cache', root: 'repo' }),
		)
	})

	it('started from the npx cache, outside any work tree → refused', () => {
		folder({ path: 'plain', files: DEV_DEPENDS })

		expect(foreignCliAnswerOf(started({ cwd: 'plain', invoked: `${CACHE}/${BIN}` }))).toEqual(
			refusal({ started: join(base, CACHE, BIN), place: 'in the npx cache', root: 'plain' }),
		)
	})

	it('started by a link that resolves into the npx cache → refused, both paths named', () => {
		repository({ path: 'repo' })
		const real = `${CACHE}/node_modules/@dialecte/cli/dist/cli.js`

		expect(foreignCliAnswerOf(started({ cwd: 'repo', invoked: 'tools/dialecte', real }))).toEqual(
			refusal({
				started: `${join(base, 'tools/dialecte')} (${join(base, real)})`,
				place: 'in the npx cache',
				root: 'repo',
			}),
		)
	})

	it('started from the node_modules of a folder above the work tree → refused', () => {
		repository({ path: 'outer/repo' })

		expect(foreignCliAnswerOf(started({ cwd: 'outer/repo', invoked: `outer/${BIN}` }))).toEqual(
			refusal({
				started: join(base, 'outer', BIN),
				place: 'above the repository',
				root: 'outer/repo',
			}),
		)
	})
})

describe('foreignCliAnswerOf: the limits of the repository', () => {
	it('an install above the main checkout, asked from a linked worktree inside it → refused', () => {
		repository({ path: 'outer/repo' })
		git({ root: join(base, 'outer/repo'), args: ['worktree', 'add', '-q', '.worktrees/one'] })

		expect(
			foreignCliAnswerOf(started({ cwd: 'outer/repo/.worktrees/one', invoked: `outer/${BIN}` })),
		).toEqual(
			refusal({
				started: join(base, 'outer', BIN),
				place: 'above the repository',
				root: 'outer/repo/.worktrees/one',
			}),
		)
	})

	it("no package up to the work tree's top, one above it that depends on the cli → none", () => {
		folder({ path: 'outer' })
		repository({ path: 'outer/repo', files: { 'src/a.ts': '' } })

		expect(
			foreignCliAnswerOf(started({ cwd: 'outer/repo/src', invoked: `${CACHE}/${BIN}` })),
		).toBeUndefined()
	})
})

describe('foreignCliAnswerOf: a command other than doctor', () => {
	it('lot --brief, started from the npx cache → refused on standard error, exit 2, lot named in both places', () => {
		repository({ path: 'repo' })

		expect(
			foreignCliAnswerOf(
				started({ command: 'lot', argv: ['--brief'], cwd: 'repo', invoked: `${CACHE}/${BIN}` }),
			),
		).toEqual(
			refusal({
				command: 'lot',
				started: join(base, CACHE, BIN),
				place: 'in the npx cache',
				root: 'repo',
			}),
		)
	})
})

describe('foreignCliAnswerOf: a cli that may run', () => {
	it('a hoisted install inside the work tree → none', () => {
		repository({
			path: 'repo',
			files: {
				'package.json': '{}',
				'packages/a/package.json': DEPENDS['package.json'],
			},
		})

		expect(
			foreignCliAnswerOf(started({ cwd: 'repo/packages/a', invoked: `repo/${BIN}` })),
		).toBeUndefined()
	})

	it('the install of the main checkout, from a linked worktree inside it → none', () => {
		repository({ path: 'repo' })
		git({ root: join(base, 'repo'), args: ['worktree', 'add', '-q', '.worktrees/one'] })

		expect(
			foreignCliAnswerOf(started({ cwd: 'repo/.worktrees/one', invoked: `repo/${BIN}` })),
		).toBeUndefined()
	})

	it('a checkout of the cli → none', () => {
		repository({ path: 'repo' })

		expect(foreignCliAnswerOf(started({ cwd: 'repo', invoked: 'cli/src/cli.ts' }))).toBeUndefined()
	})

	it("the cli's own repository → none", () => {
		repository({
			path: 'cli',
			files: { 'package.json': JSON.stringify({ name: '@dialecte/cli' }) },
		})

		expect(foreignCliAnswerOf(started({ cwd: 'cli', invoked: `${CACHE}/${BIN}` }))).toBeUndefined()
	})

	it('a package that does not depend on the cli → none', () => {
		repository({
			path: 'repo',
			files: { 'package.json': JSON.stringify({ dependencies: { other: '1' } }) },
		})

		expect(foreignCliAnswerOf(started({ cwd: 'repo', invoked: `${CACHE}/${BIN}` }))).toBeUndefined()
	})

	it('a global install → none', () => {
		repository({ path: 'repo' })

		expect(
			foreignCliAnswerOf(
				started({ cwd: 'repo', invoked: 'prefix/lib/node_modules/@dialecte/cli/dist/cli.js' }),
			),
		).toBeUndefined()
	})

	it("a parent folder's install, outside any work tree → none", () => {
		folder({ path: 'outer/plain' })

		expect(
			foreignCliAnswerOf(started({ cwd: 'outer/plain', invoked: `outer/${BIN}` })),
		).toBeUndefined()
	})
})

type Rows = Record<string, () => Parameters<typeof started>[0]>

/** `path`, a repository that holds its own install, asked from `cwd` (`path` itself by default). */
function ownInstall(path: string, params: { cwd?: string; invoked?: string } = {}) {
	repository({ path })
	const { cwd = path, invoked = `${path}/${BIN}` } = params
	return { cwd, invoked, real: installed(path) }
}

/** `member`, its own repository, its install linked into the store of `ws` above it. */
function storeMember(member: string) {
	const real = installed('ws/node_modules/.pnpm/cli@1')
	repository({ path: member })
	link({ path: `${member}/node_modules/@dialecte/cli`, to: dirname(dirname(real)) })
	return { cwd: member, invoked: `${member}/node_modules/@dialecte/cli/dist/cli.js`, real }
}

/** A workspace `ws` with its install; the package `at`, in the repository `packages/a`, linked as `linked`. */
function workspace(params: { name?: unknown; linked: string; at?: string; plain?: boolean }) {
	const root = { 'package.json': '{}' }
	if (params.plain) folder({ path: 'ws', files: root })
	else repository({ path: 'ws', files: root })
	const { at = 'packages/a' } = params
	const member = { name: params.name, devDependencies: { '@dialecte/cli': '1' } }
	const inside = at.slice('packages/a/'.length)
	repository({
		path: 'ws/packages/a',
		files: { [join(inside, 'package.json')]: JSON.stringify(member) },
	})
	link({ path: `ws/node_modules/${params.linked}`, to: `ws/${at}` })
	return { cwd: `ws/${at}`, invoked: `ws/${BIN}`, real: installed('ws') }
}

describe('foreignCliAnswerOf: an install that serves the project', () => {
	it.each(
		Object.entries<Rows[string]>({
			'a member that is its own repository, its install linked into the store above': () =>
				storeMember('ws/packages/a'),
			'a repository that stands at holder/node_modules/repo, run by its own install': () =>
				ownInstall('holder/node_modules/repo'),
			'a repository that stands at home/_npx/repo, run by its own install': () =>
				ownInstall('home/_npx/repo'),
			'its own install, started by a link outside the project that leads into it': () =>
				ownInstall('home/_npx/repo', { invoked: 'tools/dialecte' }),
			'a linked worktree inside a member, run by the install of the member': () => {
				const member = storeMember('ws/packages/a')
				worktree({ of: member.cwd, path: '.worktrees/one' })
				return { ...member, cwd: `${member.cwd}/.worktrees/one` }
			},
			"a worktree of a submodule, run by the submodule's install": () => {
				submodule()
				worktree({ of: 'app/sub', path: '.worktrees/one' })
				return { cwd: 'app/sub/.worktrees/one', invoked: `app/sub/${BIN}` }
			},
			"a worktree of a clone whose git folder is apart, run by the main checkout's install": () => {
				repository({ path: 'repo' })
				const args = ['init', '-q', '--separate-git-dir', join(base, 'apart')]
				git({ root: join(base, 'repo'), args })
				worktree({ of: 'repo', path: '.worktrees/one' })
				return { cwd: 'repo/.worktrees/one', invoked: `repo/${BIN}` }
			},
			"a linked worktree inside another, run by the outer one's install": () => {
				repository({ path: 'repo' })
				worktree({ of: 'repo', path: '.worktrees/one' })
				worktree({ of: 'repo/.worktrees/one', path: '.worktrees/two' })
				const cwd = 'repo/.worktrees/one/.worktrees/two'
				return { cwd, invoked: `repo/.worktrees/one/${BIN}` }
			},
			'a folder of its repository, not the top, run by the install there': () => {
				repository({ path: 'repo' })
				worktree({ of: 'repo', path: 'tools/one' })
				return { cwd: 'repo/tools/one', invoked: `repo/tools/${BIN}` }
			},
			'a folder above whose repository git cannot read': () => {
				writeFiles({ root: base, files: { 'outer/.git': 'gitdir: nowhere\n' } })
				repository({ path: 'outer/repo' })
				return { cwd: 'outer/repo', invoked: `outer/${BIN}` }
			},
			"a member that is its own repository ('a')": () => workspace({ name: 'a', linked: 'a' }),
			"a member that is its own repository ('a scoped name')": () =>
				workspace({ name: '@scope/a', linked: '@scope/a' }),
			"a member that is its own repository ('no name, linked by its folder')": () =>
				workspace({ linked: 'a' }),
			'a member of a workspace that is no repository': () =>
				workspace({ name: 'a', linked: 'a', plain: true }),
			'a member below the top of its repository': () =>
				workspace({ name: 'b', linked: 'b', at: 'packages/a/pkg/b' }),
		}),
	)('%s → none', (_title, build) => {
		expect(foreignCliAnswerOf(started(build()))).toBeUndefined()
	})
})

describe("foreignCliAnswerOf: the project's own install", () => {
	it('the own install → answered before any git process', () => {
		repository({ path: 'repo', files: { ...DEPENDS, 'src/a.ts': '' } })
		const real = installed('repo')
		const trace = join(base, 'git.trace')
		vi.stubEnv('GIT_TRACE', trace)
		onTestFinished(() => void vi.unstubAllEnvs())

		const answer = foreignCliAnswerOf(started({ cwd: 'repo/src', invoked: `repo/${BIN}`, real }))

		expect({ answer, ranGit: existsSync(trace) }).toEqual({ answer: undefined, ranGit: false })
	})

	it('invoked inside the project, resolved into the npx cache → refused', () => {
		ownInstall('repo')
		const real = installed(CACHE)

		const both = `${join(base, 'repo', BIN)} (${join(base, real)})`
		expect(foreignCliAnswerOf(started({ cwd: 'repo', invoked: `repo/${BIN}`, real }))).toEqual(
			refusal({ started: both, place: 'in the npx cache', root: 'repo' }),
		)
	})
})

describe('foreignCliAnswerOf: an install in the repository of the work tree', () => {
	it("a submodule, run by its superproject's install → refused", () => {
		submodule()

		expectRefusedAbove({ cwd: 'app/sub', holder: 'app' })
	})

	it('a folder of another repository, not its top, run by the install there → refused', () => {
		repository({ path: 'outer' })
		repository({ path: 'outer/tools/repo' })

		expectRefusedAbove({ cwd: 'outer/tools/repo', holder: 'outer/tools' })
	})
})

describe('foreignCliAnswerOf: a workspace above the repository', () => {
	it('a member whose name is no string, linked by its folder → none', () => {
		expect(foreignCliAnswerOf(started(workspace({ name: 5, linked: 'a' })))).toBeUndefined()
	})
	it('a repository inside the workspace that is no member, under the name of one → refused', () => {
		workspace({ name: 'a', linked: 'a' })
		const manifest = { name: 'a', dependencies: { '@dialecte/cli': '1' } }
		repository({ path: 'ws/vendor/a', files: { 'package.json': JSON.stringify(manifest) } })

		expectRefusedAbove({ cwd: 'ws/vendor/a', holder: 'ws' })
	})
})
