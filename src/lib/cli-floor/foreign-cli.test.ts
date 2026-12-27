/** Which cli is foreign to the project of the folder it runs in: its npx cache or a parent folder's install. */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import {
	git,
	initializeRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { foreignCliAnswerOf } from './foreign-cli.ts'

import { beforeEach, describe, expect, it } from 'vitest'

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

function refusal(params: { command?: string; started: string; place: string; root: string }) {
	const command = params.command ?? 'doctor'
	const root = join(base, params.root)
	return {
		stream: 'stderr',
		line: `${command}: this cli was started from ${params.started}, ${params.place}, and ${root} installs its own: run npm install in ${root}, then npx --no-install dialecte ${command} …; nothing done`,
		exitCode: 2,
	}
}

describe('foreignCliAnswerOf: a foreign cli', () => {
	it('started from the npx cache, in a work tree, a folder below the package → refused, the line whole', () => {
		repository({ path: 'repo', files: { ...DEPENDS, 'src/a.ts': '' } })

		expect(foreignCliAnswerOf(started({ cwd: 'repo/src', invoked: `${CACHE}/${BIN}` }))).toEqual(
			refusal({
				started: join(base, CACHE, BIN),
				place: 'in the npx cache',
				root: 'repo',
			}),
		)
	})

	it('started from the npx cache, outside any work tree → refused', () => {
		folder({ path: 'plain', files: DEV_DEPENDS })

		expect(foreignCliAnswerOf(started({ cwd: 'plain', invoked: `${CACHE}/${BIN}` }))).toEqual(
			refusal({
				started: join(base, CACHE, BIN),
				place: 'in the npx cache',
				root: 'plain',
			}),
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
				started({
					cwd: 'repo',
					invoked: 'prefix/lib/node_modules/@dialecte/cli/dist/cli.js',
				}),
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
