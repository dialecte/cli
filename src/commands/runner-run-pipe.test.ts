/**
 * `runner run` whose reader goes away while it lasts (a closed pipe on standard output, or on standard error with
 * `--json`): the run goes on to its one end. The child is the real cli; its pipe is really closed.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { caseEventsOf } from '../../test/lot-station-workspace.ts'
import { END_TURN, eventually } from '../factory/runner/__tests__/chat-kit.ts'
import { fakeClaudeRowOf } from '../factory/runner/__tests__/fake-agent-row.ts'
import { lockFilesOf } from '../factory/runner/__tests__/lifecycle-kit.ts'
import { shortStateHome } from '../factory/runner/__tests__/relay-kit.ts'
import { eventFramesOf, runAddressOf, runReaderOf } from './__tests__/relay-case.ts'
import { PINNED_VERSION, runChildOf } from './__tests__/runner-run-child.ts'
import { runnerLotOf } from './__tests__/runner-station-kit.ts'
import { allowOf } from './__tests__/runner-verb-run.ts'
import { pickOf } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { RelayReader } from '../factory/runner/__tests__/relay-kit.ts'
import type { ChildStream } from './__tests__/runner-run-child.ts'

/** A cli started from its sources takes over 20 s on a loaded machine: a safety net, under the run's stall. */
const CHILD_WAIT_MILLISECONDS = 45_000

/** The id of the command the run holds, once the reader has seen it. */
function askedOf(reader: RelayReader): string | undefined {
	for (const { event } of eventFramesOf(reader)) {
		if (event.kind === 'permission-asked') return event.requestId
	}
	return undefined
}

function isAlive(pid: number | undefined): boolean {
	if (pid === undefined) return false
	try {
		process.kill(pid, 0)
		return true
	} catch {
		return false
	}
}

/**
 * A reviewer run of the child cli: once it printed its started line, the case closes `stream`, lets the turn ask for a
 * command (which the run prints), allows it, and reads what the run left.
 */
async function closedPipeRunOf(params: { stream: ChildStream; argv: string[] }) {
	const lot = runnerLotOf({ station: 'reviewer', round: 1 })
	const home = shortStateHome()
	const released = join(home.path, 'ask')
	const fake = fakeClaudeRowOf({
		script: {
			initialize: {
				protocolVersion: 1,
				agentInfo: { name: 'claude-agent-acp', version: PINNED_VERSION },
				agentCapabilities: {
					loadSession: true,
					sessionCapabilities: { resume: {}, close: {}, list: {} },
				},
				authMethods: [],
			},
			turns: [
				{
					steps: [
						{ kind: 'wait-for-file', path: released },
						{
							kind: 'permission',
							options: [{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' }],
							toolCall: {
								kind: 'execute',
								title: 'Print the folder',
								rawInput: { command: 'echo done' },
							},
						},
						{ kind: 'chunk', text: 'verdict: approve' },
					],
					end: END_TURN,
				},
			],
		},
	})
	const [verb = '', ...flags] = params.argv
	const argv = [verb, lot.name, ...flags]
	const child = runChildOf({ lot, fake, stateHome: home.path, argv })
	let reader: RelayReader | undefined
	try {
		reader = await runReaderOf({ home: home.path, milliseconds: CHILD_WAIT_MILLISECONDS })
		const socket = runAddressOf({ home: home.path })?.path ?? ''
		const isStarted = await eventually({
			check: () => child.text(params.stream).includes('session-claude'),
			milliseconds: CHILD_WAIT_MILLISECONDS,
		})
		child.close(params.stream)
		writeFileSync(released, '')
		const held = reader
		await eventually({
			check: () => askedOf(held) !== undefined || child.hasExited(),
			milliseconds: CHILD_WAIT_MILLISECONDS,
		})
		const requestId = askedOf(held)
		if (requestId !== undefined) allowOf({ reader: held, requestId })
		await eventually({ check: () => child.hasExited(), milliseconds: CHILD_WAIT_MILLISECONDS })
		const isAgentStopped = await eventually({
			check: () => !isAlive(fake.pid()),
			milliseconds: CHILD_WAIT_MILLISECONDS,
		})
		const code = child.hasExited() ? await child.exited : undefined
		const ends = caseEventsOf(lot).filter((event) => event.kind === 'station.end')
		return {
			isStarted,
			code,
			ends: ends.map((event) => pickOf({ event, keys: ['verdict', 'exit'] })),
			isSocketLeft: socket === '' || existsSync(socket),
			locks: lockFilesOf(home.path),
			isAgentStopped,
		}
	} finally {
		writeFileSync(released, '')
		reader?.close()
		child.kill()
		await child.exited
		fake.dispose()
		home.dispose()
	}
}

/** One end with the station's verdict, nothing left behind. */
const ENDED_CLEAN = {
	isStarted: true,
	code: 0,
	ends: [{ verdict: 'approve', exit: 0 }],
	isSocketLeft: false,
	locks: [],
	isAgentStopped: true,
}

describe('runner run whose printed stream is closed mid-run -> the run goes on to its one end', () => {
	it.skipIf(process.platform === 'win32').each<{
		name: string
		stream: ChildStream
		argv: string[]
	}>([
		{
			name: 'standard output closed -> the end written with its verdict, socket, lock and agent gone',
			stream: 'stdout',
			argv: ['run'],
		},
		{
			name: 'standard error closed under --json -> the end written with its verdict, socket, lock and agent gone',
			stream: 'stderr',
			argv: ['run', '--json'],
		},
	])(
		'$name',
		async ({ stream, argv }) => {
			const left = await closedPipeRunOf({ stream, argv })

			expect(left).toEqual(ENDED_CLEAN)
		},
		300_000,
	)
})
