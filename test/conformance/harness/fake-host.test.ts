/** The fake host, read and driven through the real GitHub adapter. */
import { readFileSync, realpathSync } from 'node:fs'
import { delimiter, join, sep } from 'node:path'

import { createGithubHost } from '../../../src/lib/host/github/github-host.ts'
import { git, initializeRepository, temporaryFolder, writeFiles } from '../../scratch-repository.ts'
import { installFakeHost } from './fake-host.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FakeHostChecks, FakeHostState } from './fake-host.types.ts'

/**
 * The bound of a case: a few git commands and a few `gh` calls, each of which the adapter itself kills after 60 s at
 * most; a guard against a hang, never a measure of speed.
 */
const HOST_CASE_TIMEOUT = 180_000

/**
 * A repository with `main` and a branch `feat/greet` of two commits, both pushed to a bare remote, and a fake host
 * of that remote first on the PATH.
 */
async function hostedRepository(params: { checks: FakeHostChecks }) {
	const folder = realpathSync(temporaryFolder('dialecte-fake-host-'))
	const repository = initializeRepository({ root: join(folder, 'repository') })
	const remote = join(folder, 'remote.git')
	git({ root: folder, args: ['init', '-q', '--bare', '-b', 'main', remote] })
	git({ root: repository, args: ['remote', 'add', 'origin', remote] })
	git({ root: repository, args: ['push', '-q', '-u', 'origin', 'main'] })
	git({ root: repository, args: ['checkout', '-q', '-b', 'feat/greet'] })
	for (const name of ['first', 'second']) {
		writeFiles({ root: repository, files: { [`${name}.txt`]: `${name}\n` } })
		git({ root: repository, args: ['add', '-A'] })
		git({ root: repository, args: ['commit', '-q', '-m', `feat: ${name}`] })
	}
	git({ root: repository, args: ['push', '-q', '-u', 'origin', 'feat/greet'] })
	const head = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
	const hostFolder = join(folder, 'host')
	const installed = installFakeHost({ folder: hostFolder, remote, checks: params.checks })
	await expect(installed).resolves.toEqual({
		binFolder: expect.stringContaining(hostFolder + sep),
		stateFile: expect.stringContaining(hostFolder + sep),
	})
	const fake = await installed
	vi.stubEnv('PATH', `${fake.binFolder}${delimiter}${process.env.PATH ?? ''}`)
	return { repository, remote, head, fake, host: createGithubHost() }
}

/** The calls the fake host did not know. */
function unknownCallsOf(params: { stateFile: string }): string[][] {
	const state: FakeHostState = JSON.parse(readFileSync(params.stateFile, 'utf8'))
	return state.unknownCalls
}

/** The draft every case opens on `feat/greet`. */
const DRAFT = {
	branch: 'feat/greet',
	base: 'main',
	title: 'feat: greet a name',
	body: 'The greeting.',
	draft: true,
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('fake host', { timeout: HOST_CASE_TIMEOUT }, () => {
	it('a branch with no change request reads as none', async () => {
		const { repository, fake, host } = await hostedRepository({ checks: 'pending' })

		expect(host.readChangeRequest({ root: repository, ref: 'feat/greet' })).toBeUndefined()
		expect(unknownCallsOf({ stateFile: fake.stateFile })).toEqual([])
	})

	it('a change request opened, edited, queued and taken back reads back as the adapter reads it', async () => {
		const { repository, remote, head, fake, host } = await hostedRepository({ checks: 'pending' })
		const root = repository
		const mainBefore = git({ root: remote, args: ['rev-parse', 'main'] })

		const opened = host.openChangeRequest({ root, ...DRAFT })

		expect(opened).toEqual({
			number: 1,
			url: expect.stringMatching(/\/pull\/1$/),
			title: 'feat: greet a name',
			body: 'The greeting.',
			state: 'open',
			draft: true,
			queued: false,
			head,
			base: 'main',
			filesUrl: expect.stringMatching(/\/pull\/1\/files$/),
		})
		expect(host.readChangeRequest({ root, ref: '1' })).toEqual(opened)
		expect(host.readChecks({ root, number: 1 })).toMatchObject({
			head,
			state: 'pending',
			failing: [],
		})

		writeFiles({ root: repository, files: { 'third.txt': 'third\n' } })
		git({ root: repository, args: ['add', '-A'] })
		git({ root: repository, args: ['commit', '-q', '-m', 'feat: third'] })
		git({ root: repository, args: ['push', '-q'] })
		const pushed = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
		expect(host.readChangeRequest({ root, ref: '1' })).toMatchObject({ head: pushed })
		expect(host.readChecks({ root, number: 1 })).toMatchObject({ head: pushed })

		expect(
			host.editChangeRequest({
				root,
				number: 1,
				title: 'feat: greet every name',
				body: 'The greeting.\n\nOf every name.',
			}),
		).toBeUndefined()
		expect(host.readChangeRequest({ root, ref: 'feat/greet' })).toMatchObject({
			number: 1,
			title: 'feat: greet every name',
			body: 'The greeting.\n\nOf every name.',
			draft: true,
		})

		expect(host.queueChangeRequest({ root, number: 1, draft: true })).toBeUndefined()
		expect(host.readChangeRequest({ root, ref: '1' })).toMatchObject({
			state: 'open',
			draft: false,
			queued: true,
		})
		expect(host.readQueued({ root, number: 1 })).toEqual({ queued: true })
		expect(host.readQueueKind({ root, number: 1 })).toEqual({ kind: 'queue', noun: 'merge queue' })

		expect(host.draftChangeRequest({ root, number: 1, queued: true, draft: false })).toBeUndefined()
		expect(host.readChangeRequest({ root, ref: '1' })).toMatchObject({
			state: 'open',
			draft: true,
			queued: false,
		})
		expect(host.readQueued({ root, number: 1 })).toEqual({ queued: false })
		expect(git({ root: remote, args: ['rev-parse', 'main'] })).toBe(mainBefore)
		expect(unknownCallsOf({ stateFile: fake.stateFile })).toEqual([])
	})

	it('a change request queued with green checks is merged: one squash commit on main, its head kept', async () => {
		const { repository, remote, head, fake, host } = await hostedRepository({ checks: 'green' })
		const root = repository
		const mainBefore = git({ root: remote, args: ['rev-parse', 'main'] }).trim()
		host.openChangeRequest({ root, ...DRAFT })

		expect(host.readChecks({ root, number: 1 })).toMatchObject({
			head,
			state: 'green',
			failing: [],
			pending: [],
		})
		expect(host.queueChangeRequest({ root, number: 1, draft: true })).toBeUndefined()

		expect(host.readChangeRequest({ root, ref: '1' })).toMatchObject({ state: 'merged', head })
		const [merged, ...parents] = git({
			root: remote,
			args: ['rev-list', '--parents', '-n', '1', 'main'],
		})
			.trim()
			.split(' ')
		expect(parents).toEqual([mainBefore])
		expect(merged).not.toBe(head)
		expect(git({ root: remote, args: ['rev-parse', 'main^{tree}'] })).toBe(
			git({ root: repository, args: ['rev-parse', `${head}^{tree}`] }),
		)
		expect(unknownCallsOf({ stateFile: fake.stateFile })).toEqual([])
	})

	it('a call it does not know is refused and kept in its list; the stack probe is one it knows', async () => {
		const { repository, fake, host } = await hostedRepository({ checks: 'pending' })
		const root = repository

		expect(host.probeStacks({ root })).toEqual({ stacks: false, why: 'gh stack is not installed' })
		expect(unknownCallsOf({ stateFile: fake.stateFile })).toEqual([])

		expect(
			host.linkStack({
				root,
				parent: 'https://github.com/scratch/greeting/pull/1',
				child: 'https://github.com/scratch/greeting/pull/2',
			}),
		).toEqual({ refusal: expect.stringMatching(/^gh stack link: .*stack link/) })
		expect(unknownCallsOf({ stateFile: fake.stateFile })).toEqual([
			[
				'stack',
				'link',
				'https://github.com/scratch/greeting/pull/1',
				'https://github.com/scratch/greeting/pull/2',
			],
		])
	})

	it('a call it fails to answer is refused and kept in its list, with why', async () => {
		const { repository, remote, fake, host } = await hostedRepository({ checks: 'pending' })
		const root = repository
		host.openChangeRequest({ root, ...DRAFT })
		git({ root: remote, args: ['update-ref', '-d', 'refs/heads/feat/greet'] })

		expect(host.readChecks({ root, number: 1 })).toEqual({
			refusal: expect.stringContaining('git rev-parse'),
		})
		const state: FakeHostState = JSON.parse(readFileSync(fake.stateFile, 'utf8'))
		expect(state.failedCalls).toEqual([
			{
				argv: ['pr', 'view', '1', '--json', 'headRefOid,statusCheckRollup'],
				error: expect.stringContaining('git rev-parse refs/heads/feat/greet'),
			},
		])
		expect(state.unknownCalls).toEqual([])
	})
})
