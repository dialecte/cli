/** The list of open change requests through the vendor selection: refused with no vendor, forwarded per root. */
import { chmodSync, existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { createScratchRepository, git, temporaryFolder } from '../../../test/scratch-repository.ts'
import { takeRefusingGhCalls } from '../../../test/suite-guard/refusing-gh.ts'
import { createHost } from './select-host.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { HostAdapter } from './host.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A scratch repository with `origin` as its origin. */
function repositoryWith(origin: string): string {
	const root = createScratchRepository()
	git({ root, args: ['remote', 'add', 'origin', origin] })
	return root
}

/** A host that asks neither ssh nor the personal config. */
function hostOffline(): HostAdapter {
	return createHost({ sshHostname: () => undefined, readHostKey: () => undefined })
}

/** What the list read of `root` answers, or `{ threw }` so a throw is an assertion failure. */
function listed(params: { host: HostAdapter; root: string }): unknown {
	try {
		return params.host.listOpenChangeRequests({ root: params.root })
	} catch (error) {
		return { threw: error instanceof Error ? error.message : String(error) }
	}
}

/** A `gh` first on the PATH that answers an empty list and appends the folder of each call to the returned file. */
function fakeGhLoggingFolders(): string {
	const folder = temporaryFolder('dialecte-fake-gh-open-list-')
	const script = join(folder, 'gh')
	const log = join(folder, 'gh.folders')
	writeFileSync(script, `#!/bin/sh\npwd -P >> '${log}'\nprintf '%s' '[]'\n`)
	chmodSync(script, 0o755)
	vi.stubEnv('PATH', `${folder}${delimiter}${process.env.PATH ?? ''}`)
	return log
}

describe('createHost: listOpenChangeRequests', () => {
	it('no vendor → the refusal every read of that root answers, nothing spawned', () => {
		const root = repositoryWith('https://git.company.com/team/repo.git')
		const host = hostOffline()
		const refused = host.readChecks({ root, number: 1 })

		expect([listed({ host, root }), takeRefusingGhCalls()]).toEqual([refused, []])
	})

	it('a root that no longer exists → a refusal naming it, nothing spawned', () => {
		const root = temporaryFolder('dialecte-gone-root-')
		rmSync(root, { recursive: true })

		expect([listed({ host: hostOffline(), root }), takeRefusingGhCalls()]).toEqual([
			{ refusal: expect.stringContaining(root) },
			[],
		])
	})

	it('two served roots and one with no vendor → each call to its own root’s vendor', () => {
		const log = fakeGhLoggingFolders()
		const first = repositoryWith('https://github.com/example/first.git')
		const second = repositoryWith('https://github.com/example/second.git')
		const unserved = repositoryWith('https://git.company.com/team/repo.git')
		const host = hostOffline()

		const answers = [first, unserved, second, first].map((root) => listed({ host, root }))
		const folders = existsSync(log) ? readFileSync(log, 'utf8').trimEnd().split('\n') : []

		expect([answers, folders]).toEqual([
			[[], { refusal: expect.stringContaining('git.company.com') }, [], []],
			[first, second, first].map((root) => realpathSync(root)),
		])
	})
})
