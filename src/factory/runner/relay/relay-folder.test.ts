/**
 * The relay's folder and address: the folder made owner-only under the state home, or refused when shared, linked or
 * foreign; the address derived from the session lock's name, or refused when too long. The lines are written out
 * here, never read from the constants under test.
 */
import {
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	statSync,
	symlinkSync,
	chmodSync,
} from 'node:fs'
import { join } from 'node:path'

import { shortStateHome } from '../__tests__/relay-kit.ts'
import { sessionLockPath } from '../session-lock.ts'
import { relayAddressOf } from './relay-address.ts'
import { relayFolderOf } from './relay-folder.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { ShortStateHome } from '../__tests__/relay-kit.ts'

const homes: ShortStateHome[] = []

function homeOf(): ShortStateHome {
	const home = shortStateHome()
	homes.push(home)
	return home
}

afterEach(() => {
	for (const home of homes.splice(0)) home.dispose()
})

describe('relayAddressOf: the folder, the row id and the session id -> the socket named by the lock hash, or too long', () => {
	it.skipIf(process.platform === 'win32')(
		'a short state home -> <folder>/<lock hash>.sock, at most 100 bytes',
		() => {
			const home = homeOf()
			const folder = join(home.path, 'dialecte', 'relay')
			const hash = sessionLockPath({
				agentId: 'claude-agent-acp',
				sessionId: 'session-claude',
				stateHome: { environment: home.env },
			})
				.split('/')
				.pop()
				?.replace('.lock', '')

			const address = relayAddressOf({
				folder,
				agentId: 'claude-agent-acp',
				sessionId: 'session-claude',
			})

			expect(address).toEqual({ path: `${folder}/${hash}.sock` })
			expect(Buffer.byteLength(`${folder}/${hash}.sock`)).toBeLessThanOrEqual(100)
		},
	)

	it.skipIf(process.platform === 'win32')(
		'a folder whose address passes 100 bytes -> relay-address-too-long naming the address and the limit',
		() => {
			const folder = `/tmp/${'x'.repeat(90)}/dialecte/relay`

			const address = relayAddressOf({
				folder,
				agentId: 'claude-agent-acp',
				sessionId: 'session-claude',
			})

			const hash = sessionLockPath({
				agentId: 'claude-agent-acp',
				sessionId: 'session-claude',
				stateHome: { environment: { XDG_STATE_HOME: '/x' } },
			})
				.split('/')
				.pop()
				?.replace('.lock', '')
			expect(address).toEqual({
				refusal: 'relay-address-too-long',
				line: `the relay address ${folder}/${hash}.sock is longer than 100 bytes: set XDG_STATE_HOME to a shorter absolute folder`,
			})
		},
	)
})

describe('relayFolderOf: the state home -> an owner-only folder under it, or a refusal naming why it is not', () => {
	it.skipIf(process.platform === 'win32')(
		'no folder yet -> made as <state home>/dialecte/relay with mode 0700, and the same answer a second time',
		() => {
			const home = homeOf()

			const first = relayFolderOf({ stateHome: { environment: home.env } })
			const second = relayFolderOf({ stateHome: { environment: home.env } })

			expect(first).toEqual({ path: `${home.path}/dialecte/relay` })
			expect(second).toEqual(first)
			expect(statSync(`${home.path}/dialecte/relay`).mode & 0o777).toBe(0o700)
		},
	)

	it.skipIf(process.platform === 'win32')(
		'a folder of mode 0755 -> relay-folder-unsafe naming mode 755, the mode left as found',
		() => {
			const home = homeOf()
			const path = `${home.path}/dialecte/relay`
			mkdirSync(path, { recursive: true })
			chmodSync(path, 0o755)

			const folder = relayFolderOf({ stateHome: { environment: home.env } })

			expect(folder).toEqual({
				refusal: 'relay-folder-unsafe',
				line: `the relay folder ${path} is not a folder of this user's alone: mode 755`,
			})
			expect(statSync(path).mode & 0o777).toBe(0o755)
		},
	)

	it.skipIf(process.platform === 'win32')(
		'a link to a folder -> relay-folder-unsafe naming a link',
		() => {
			const home = homeOf()
			const target = mkdtempSync(join(realpathSync.native('/tmp'), 'r-target-'))
			try {
				chmodSync(target, 0o700)
				mkdirSync(`${home.path}/dialecte`, { recursive: true })
				symlinkSync(target, `${home.path}/dialecte/relay`)

				const folder = relayFolderOf({ stateHome: { environment: home.env } })

				expect(folder).toEqual({
					refusal: 'relay-folder-unsafe',
					line: `the relay folder ${home.path}/dialecte/relay is not a folder of this user's alone: a link`,
				})
			} finally {
				rmSync(target, { recursive: true, force: true })
			}
		},
	)

	it.skipIf(process.platform === 'win32' || process.getuid === undefined)(
		'a folder owned by another user (the uid asked for is not the owner) -> relay-folder-unsafe naming the owner uid',
		() => {
			const home = homeOf()
			const owner = process.getuid?.() ?? 0

			const folder = relayFolderOf({
				stateHome: { environment: home.env },
				uid: owner + 1,
			})

			expect(folder).toEqual({
				refusal: 'relay-folder-unsafe',
				line: `the relay folder ${home.path}/dialecte/relay is not a folder of this user's alone: owned by uid ${owner}`,
			})
		},
	)
})
