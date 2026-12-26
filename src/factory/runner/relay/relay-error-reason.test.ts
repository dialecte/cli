/**
 * The relay tells a thrown value by its code, else its name, never its message: the folder refusal and the listen
 * refusal.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { shortStateHome } from '../__tests__/relay-kit.ts'
import { relayEntryClearedOf, relayFolderOf } from './relay-folder.ts'
import { startRelay } from './relay-server.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ShortStateHome } from '../__tests__/relay-kit.ts'
import type { RunnerSession } from '../runner.types.ts'

vi.mock('node:fs', async function (importOriginal) {
	const actual = await importOriginal<typeof import('node:fs')>()
	return { ...actual, mkdirSync: vi.fn(actual.mkdirSync) }
})

const homes: ShortStateHome[] = []

function homeOf(): ShortStateHome {
	const home = shortStateHome()
	homes.push(home)
	return home
}

afterEach(() => {
	for (const home of homes.splice(0)) home.dispose()
})

describe('the reason of an error the relay caught', () => {
	it.skipIf(process.platform === 'win32')(
		'a state home that is a file -> the folder refusal names the code',
		() => {
			const home = homeOf()
			const file = join(home.path, 'state-file')
			writeFileSync(file, '')

			const folder = relayFolderOf({ stateHome: { environment: { XDG_STATE_HOME: file } } })

			expect(folder).toEqual({
				refusal: 'relay-folder-unsafe',
				line: `the relay folder ${file}/dialecte/relay is not a folder of this user's alone: ENOTDIR`,
			})
		},
	)

	it.skipIf(process.platform === 'win32')(
		'an error without a code -> the folder refusal names its name, never its message',
		() => {
			const home = homeOf()
			vi.mocked(mkdirSync).mockImplementationOnce(() => {
				throw Object.assign(new Error('FAKE-VALUE'), { name: 'FakeName' })
			})

			const folder = relayFolderOf({ stateHome: { environment: home.env } })

			expect(folder).toEqual({
				refusal: 'relay-folder-unsafe',
				line: `the relay folder ${home.path}/dialecte/relay is not a folder of this user's alone: FakeName`,
			})
		},
	)

	it.skipIf(process.platform === 'win32')(
		'an address under a file -> the clearing refusal names the code',
		() => {
			const home = homeOf()
			const file = join(home.path, 'plain-file')
			writeFileSync(file, '')

			const refusal = relayEntryClearedOf({ address: { path: join(file, 'x.sock') } })

			expect(refusal).toEqual({
				refusal: 'relay-folder-unsafe',
				line: `the relay folder ${file} is not a folder of this user's alone: ENOTDIR`,
			})
		},
	)

	it.skipIf(process.platform === 'win32')(
		'a file at the socket address -> the listen refusal names the code',
		async () => {
			const home = homeOf()
			const path = join(home.path, 'taken.sock')
			writeFileSync(path, '')

			const relay = await startRelay({
				session: { subscribe: () => () => undefined } as unknown as RunnerSession,
				address: { path },
				hello: {
					sessionId: 'session-double',
					agentPin: 'double@1',
					lot: '0001-double',
					station: 'test-writer',
					step: 1,
					round: null,
					run: 'run-double',
				},
				onStop: () => undefined,
			})

			expect(relay).toEqual({
				refusal: 'relay-folder-unsafe',
				line: `the relay folder ${path} is not a folder of this user's alone: EADDRINUSE`,
			})
		},
	)
})
