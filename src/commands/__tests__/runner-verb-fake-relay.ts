/** A relay that says hello and then fails its client, listening where the live run's socket was. */
import { once } from 'node:events'
import { rmSync } from 'node:fs'
import { createServer } from 'node:net'

import { SESSION } from './runner-verb-run.ts'
import { startAndEndOf } from './station-case.ts'

import type { StationCase } from './station-case.ts'
import type { Socket } from 'node:net'

const LISTEN_WAIT_MILLISECONDS = 5_000

/**
 * Replaces the socket at `path` with a server that gives each connection to `answer`, with the hello line of the run.
 * `close` drops every connection and the server.
 */
export async function fakeRelayAt(params: {
	run: StationCase
	path: string
	answer(connection: { socket: Socket; helloLine: string }): void
}): Promise<{ close(): void }> {
	const { run, path, answer } = params
	const hello = {
		schema: 1,
		type: 'hello',
		sessionId: SESSION,
		agentPin: 'claude-agent-acp@1.2.3',
		lot: run.lot.name,
		station: 'test-writer',
		step: 1,
		round: null,
		run: startAndEndOf(run.recorded()).start?.id,
		historyCut: 0,
	}
	const accepted: Socket[] = []
	const server = createServer((socket) => {
		accepted.push(socket)
		socket.on('error', () => undefined)
		answer({ socket, helloLine: `${JSON.stringify(hello)}\n` })
	})
	rmSync(path)
	server.listen(path)
	await once(server, 'listening', { signal: AbortSignal.timeout(LISTEN_WAIT_MILLISECONDS) })
	return {
		close: () => {
			for (const socket of accepted) socket.destroy()
			server.close()
		},
	}
}
