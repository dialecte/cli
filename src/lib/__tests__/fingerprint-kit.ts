/** Scratch repositories for what git and npm load in a worktree: hooks, settings, `.npmrc`. */
import { spawnSync } from 'node:child_process'
import {
	appendFileSync,
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import {
	createScratchRepository,
	git,
	isolateGitConfig,
	temporaryFolder,
} from '../../../test/scratch-repository.ts'

import { vi } from 'vitest'

/**
 * A scratch repository that reads only the test's own git config and home, and a folder outside it. The caller
 * restores the environment (`vi.unstubAllEnvs`).
 */
export function createProgramRepository(): { root: string; outside: string; home: string } {
	isolateGitConfig()
	const home = realpathSync(temporaryFolder('dialecte-home-'))
	vi.stubEnv('HOME', home)
	const root = realpathSync(createScratchRepository())
	const outside = realpathSync(temporaryFolder('dialecte-outside-'))
	return { root, outside, home }
}

/** Writes `text` at `file`, its folders made; `mode` is set whatever the umask says. */
export function writeFileAt(params: { file: string; text: string; mode?: number }): void {
	mkdirSync(dirname(params.file), { recursive: true })
	writeFileSync(params.file, params.text)
	if (params.mode !== undefined) chmodSync(params.file, params.mode)
}

/** Appends lines to the repository's own config by hand, so no `GIT_CONFIG` can send them elsewhere. */
export function appendRepositoryConfig(params: { root: string; lines: string }): void {
	appendFileSync(join(params.root, '.git', 'config'), params.lines)
}

/** Replaces a text of the repository's own config by hand. */
export function replaceInRepositoryConfig(params: {
	root: string
	from: string
	to: string
}): void {
	const file = join(params.root, '.git', 'config')
	const text = readFileSync(file, 'utf8')
	if (!text.includes(params.from)) throw new Error(`the config holds no ${params.from}`)
	writeFileSync(file, text.replace(params.from, params.to))
}

/** Sets a key in the repository's own config. */
export function setConfig(params: { root: string; key: string; value: string }): void {
	git({ root: params.root, args: ['config', params.key, params.value] })
}

/** Husky's layout: its runner and two wrappers in `.husky/_`, and `core.hooksPath` naming that folder. */
export function writeHuskyLayout(params: { root: string }): void {
	const folder = join(params.root, '.husky', '_')
	writeFileAt({ file: join(folder, 'h'), text: '#!/bin/sh\n' })
	for (const name of ['pre-commit', 'pre-push'])
		writeFileAt({
			file: join(folder, name),
			text: '#!/bin/sh\n. "$(dirname "$0")/h"\n',
			mode: 0o755,
		})
	setConfig({ root: params.root, key: 'core.hooksPath', value: '.husky/_' })
}

/** Points the link at `link` to `target`, replacing what it led to. */
export function repointLink(params: { link: string; target: string }): void {
	rmSync(params.link)
	symlinkSync(params.target, params.link)
}

/** A pipe at `path`: opening it for reading would block until a writer comes. */
export function makePipe(path: string): void {
	const run = spawnSync('mkfifo', [path], { encoding: 'utf8' })
	if (run.status !== 0) throw new Error(`mkfifo ${path} failed: ${run.stderr}`)
}

/** Whether the temporary folder's volume finds a file under another case of its name. */
export function temporaryVolumeFoldsCase(): boolean {
	const folder = mkdtempSync(join(tmpdir(), 'dialecte-case-'))
	try {
		writeFileSync(join(folder, 'name'), '')
		return existsSync(join(folder, 'NAME'))
	} finally {
		rmSync(folder, { recursive: true, force: true })
	}
}
