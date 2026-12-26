/**
 * `connectRelay` against an address that holds no live relay: a socket that accepts and never sends a hello is
 * refused after the client's wait. The line is written out here, never read from the constant under test.
 */
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'

import { shortStateHome } from '../__tests__/relay-kit.ts'
import { sessionLockPath } from '../session-lock.ts'
import { connectRelay } from './relay-client.ts'

import { describe, expect, it } from 'vitest'

import type { Socket } from 'node:net'

describe('connectRelay: a socket that accepts and never sends a hello -> relay-no-hello after the wait, with its exact line', () => {
	it.skipIf(process.platform === 'win32')(
		'an address whose server stays silent for 1000 ms -> the refusal relay-no-hello naming the address and the wait',
		async () => {
			const home = shortStateHome()
			const accepted: Socket[] = []
			const server = createServer((socket) => accepted.push(socket))
			try {
				const folder = join(home.path, 'dialecte', 'relay')
				mkdirSync(folder, { recursive: true, mode: 0o700 })
				const hash = sessionLockPath({
					agentId: 'claude-agent-acp',
					sessionId: 'session-claude',
					stateHome: { environment: home.env },
				})
					.split('/')
					.pop()
					?.replace('.lock', '')
				const address = `${folder}/${hash}.sock`
				server.listen(address)

				// spread so the case compiles before `connectRelay` names the state home
				const located = { stateHome: { environment: home.env } }
				const answer = await connectRelay({
					session: { sessionId: 'session-claude', agentId: 'claude-agent-acp', pid: process.pid },
					...located,
				})

				expect(answer).toEqual({
					refusal: 'relay-no-hello',
					line: `the relay at ${address} sent no hello within 1000 ms: it is not a live run's relay`,
				})
			} finally {
				for (const socket of accepted) socket.destroy()
				server.close()
				home.dispose()
			}
		},
	)
})
