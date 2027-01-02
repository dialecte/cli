/**
 * What `npx --no-install dialecte` would run in a folder (`npxRunsTheCli`): true only where npm would run the bin of
 * `@dialecte/cli`. Every folder is built from small files and links; npm is never started.
 */
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { temporaryFolder } from '../../test/scratch-repository.ts'
import { npxRunsTheCli } from './orchestrate-line-npx.ts'

import { describe, expect, it } from 'vitest'

const CLI_MANIFEST = { name: '@dialecte/cli', bin: { dialecte: 'dist/cli.js' } }

/** The folder a case asks about, in a new temporary folder of its own. */
type Build = (root: string) => string

function writeAt(params: { root: string; path: string; text?: string }): void {
	const file = join(params.root, params.path)
	mkdirSync(join(file, '..'), { recursive: true })
	writeFileSync(file, params.text ?? '')
}

function writeManifest(params: { folder: string; manifest: object }): void {
	writeAt({ root: params.folder, path: 'package.json', text: JSON.stringify(params.manifest) })
}

/** The `dist/cli.js` of the package at `folder`, with the file mode `mode`. */
function writeBin(params: { folder: string; mode?: number }): void {
	writeAt({ root: params.folder, path: 'dist/cli.js' })
	chmodSync(join(params.folder, 'dist/cli.js'), params.mode ?? 0o755)
}

/** `node_modules/.bin/dialecte` of `folder`, leading to the bin of the installed package `name`. */
function install(params: { folder: string; name?: string }): void {
	const name = params.name ?? '@dialecte/cli'
	const installed = join(params.folder, 'node_modules', name)
	writeManifest({ folder: installed, manifest: { ...CLI_MANIFEST, name } })
	writeBin({ folder: installed })
	mkdirSync(join(params.folder, 'node_modules/.bin'), { recursive: true })
	symlinkSync(`../${name}/dist/cli.js`, join(params.folder, 'node_modules/.bin/dialecte'))
}

/** A package with `manifest` that installs the cli. */
function installing(manifest: object): Build {
	return function build(root) {
		writeManifest({ folder: root, manifest })
		install({ folder: root })
		return root
	}
}

/** A package that installs the cli, below a package.json holding `parent`. */
function member(parent: string): Build {
	return function build(root) {
		writeAt({ root, path: 'package.json', text: parent })
		const folder = installing({ name: 'pkg-a' })
		mkdirSync(join(root, 'member'))
		return folder(join(root, 'member'))
	}
}

const RUNS: Record<string, Build> = {
	'F2 a package that installs the cli and offers no bin': installing({ name: 'pkg-a' }),
	'F27 a bin key dialecte-xmlfmt': installing({
		name: 'pkg-a',
		bin: { 'dialecte-xmlfmt': 'x.js' },
	}),
	'F27 a bin key dialecte-mcp': installing({ name: 'pkg-a', bin: { 'dialecte-mcp': 'x.js' } }),
	'F27 a bin key create-dialecte': installing({
		name: 'create-dialecte',
		bin: { 'create-dialecte': 'x.js' },
	}),
	'F27 a package above that declares no workspaces': member('{"name":"parent"}'),
	"F2 the cli's own package, without .bin": (root) => {
		writeManifest({ folder: root, manifest: CLI_MANIFEST })
		writeBin({ folder: root })
		return root
	},
	"F2 the cli's own package with a string bin": (root) => {
		writeManifest({ folder: root, manifest: { name: '@dialecte/cli', bin: 'dist/cli.js' } })
		writeBin({ folder: root })
		return root
	},
}

const DOES_NOT_RUN: Record<string, Build> = {
	'F27 an own bin key dialecte': installing({ name: 'pkg-a', bin: { dialecte: 'x.js' } }),
	'F27 a bin key x/dialecte': installing({ name: 'pkg-a', bin: { 'x/dialecte': 'x.js' } }),
	'F27 a bin key x\\dialecte': installing({ name: 'pkg-a', bin: { 'x\\dialecte': 'x.js' } }),
	'F27 a bin key x:dialecte': installing({ name: 'pkg-a', bin: { 'x:dialecte': 'x.js' } }),
	'F27 a bin key dialecte/': installing({ name: 'pkg-a', bin: { 'dialecte/': 'x.js' } }),
	'F27 a bin key x/dialecte/': installing({ name: 'pkg-a', bin: { 'x/dialecte/': 'x.js' } }),
	"F27 the cli's own package with two bin keys that name dialecte": (root) => {
		const bin = { dialecte: 'dist/cli.js', 'x/dialecte': 'other.js' }
		writeManifest({ folder: root, manifest: { ...CLI_MANIFEST, bin } })
		writeBin({ folder: root })
		writeAt({ root, path: 'other.js' })
		return root
	},
	'F27 a folder that holds the PATH delimiter': (root) => {
		const folder = join(root, `a${delimiter}b`)
		mkdirSync(folder)
		return installing({ name: 'pkg-a' })(folder)
	},
	'F27 an installed bin without the execute bit': (root) => {
		installing({ name: 'pkg-a' })(root)
		chmodSync(join(root, 'node_modules/@dialecte/cli/dist/cli.js'), 0o644)
		return root
	},
	'F27 a string bin under a name ending in /dialecte': installing({
		name: '@foo/dialecte',
		bin: 'x.js',
	}),
	'F27 a string bin under the name dialecte': installing({ name: 'dialecte', bin: 'x.js' }),
	'F27 directories.bin': installing({ name: 'pkg-a', directories: { bin: 'bin' } }),
	'F27 a member below a package with workspaces': member('{"workspaces":["member"]}'),
	'F27 a package above that cannot be read': member('{'),
	'F27 a workspace root two levels up': (root) => {
		writeAt({ root, path: 'package.json', text: '{"workspaces":["packages/*"]}' })
		const folder = join(root, 'packages/member')
		mkdirSync(folder, { recursive: true })
		return installing({ name: 'pkg-a' })(folder)
	},
	"F27 the cli's own package with an .npmrc": (root) => {
		writeManifest({ folder: root, manifest: CLI_MANIFEST })
		writeBin({ folder: root })
		writeAt({ root, path: '.npmrc' })
		return root
	},
	'F27 a folder with an .npmrc': (root) => {
		writeAt({ root, path: '.npmrc' })
		return installing({ name: 'pkg-a' })(root)
	},
	'F27 no package.json': (root) => {
		install({ folder: root })
		return root
	},
	'F27 a subfolder of a package that installs the cli': (root) => {
		installing({ name: 'pkg-a' })(root)
		mkdirSync(join(root, 'sub'))
		return join(root, 'sub')
	},
	'F27 a package.json that cannot be read': (root) => {
		writeAt({ root, path: 'package.json', text: '{' })
		install({ folder: root })
		return root
	},
	'F27 no .bin/dialecte': (root) => {
		writeManifest({ folder: root, manifest: { name: 'pkg-a' } })
		return root
	},
	'F27 a .bin/dialecte that leads to another package': (root) => {
		writeManifest({ folder: root, manifest: { name: 'pkg-a' } })
		install({ folder: root, name: 'other-cli' })
		return root
	},
	'F27 a .bin/dialecte that is a script, not a link': (root) => {
		writeManifest({ folder: root, manifest: { name: 'pkg-a' } })
		writeAt({ root, path: 'node_modules/.bin/dialecte' })
		chmodSync(join(root, 'node_modules/.bin/dialecte'), 0o755)
		return root
	},
	"F27 the cli's own package with a bin without the execute bit": (root) => {
		writeManifest({ folder: root, manifest: CLI_MANIFEST })
		writeBin({ folder: root, mode: 0o644 })
		return root
	},
	"F27 the cli's own package without its bin file": (root) => {
		writeManifest({ folder: root, manifest: CLI_MANIFEST })
		return root
	},
}

describe('npxRunsTheCli', () => {
	it.each(Object.entries(RUNS))('%s -> the cli runs', (_title, build) => {
		const folder = build(temporaryFolder('dialecte-line-npx-'))

		expect(npxRunsTheCli({ folder })).toBe(true)
	})

	it.each(Object.entries(DOES_NOT_RUN))('%s -> not the cli', (_title, build) => {
		const folder = build(temporaryFolder('dialecte-line-npx-'))

		expect(npxRunsTheCli({ folder })).toBe(false)
	})
})
