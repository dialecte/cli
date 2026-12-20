/**
 * Stopping an agent (design SO4-A sections 3 and 4, cases E-6 to E-8): sessions closed, locks released, the tree
 * stopped while it is ours, survivors that kept their recorded start time reported in `left` and never chased, a
 * pid whose start time changed (a reused pid) never signalled and never reported.
 */
import { isProcessAlive } from '../../lib/process-alive.ts'
import { processStartTime } from '../../lib/process-start-time.ts'
import {
	agentAliveOf,
	eventually,
	openedOf,
	scriptOf,
	promptTextsOf,
	turnOf,
	valueWithin,
} from './__tests__/chat-kit.ts'
import { killQuietly } from './__tests__/fake-agent-row.ts'
import {
	LIFECYCLE_SCRIPT,
	lifecycleKitOf,
	lockFilesOf,
	openOf,
	requestsOf,
} from './__tests__/lifecycle-kit.ts'
import { startAgent } from './start-agent.ts'

import { afterEach, describe, expect, it } from 'vitest'

import type { FakeAgent } from './__tests__/fake-agent-row.ts'

const kit = lifecycleKitOf()

afterEach(async () => {
	await kit.cleanup()
})

/** The pid of the child the fake logged, once it did. */
function childPidOf(fake: FakeAgent): number | undefined {
	const child = fake.log().find((entry) => entry.kind === 'child')
	return child?.kind === 'child' ? child.pid : undefined
}

/** Kills what a case left behind, whatever the case's assertions did. */
function killIfAlive(pid: number | undefined): void {
	if (pid !== undefined) killQuietly({ pid })
}

describe('stop: sessions, locks and the tree', () => {
	it('E-6: stop with the fake holding a child -> both gone, nothing left, the session closed, its lock released', async () => {
		const script = scriptOf({
			turns: [turnOf({ steps: [{ kind: 'spawn-child', ignoreTerm: false, detached: false }] })],
		})
		const { fake, connection, session } = await openedOf({ kit, script })
		await session.prompt({ text: 'one', from: 'runner' })
		const childPid = childPidOf(fake)
		const locksBefore = lockFilesOf(fake.folder).length
		// `left` is computed only after the agent's exit has been awaited (a zombie pid still answers a signal 0)
		const report = await connection.stop()
		await eventually({ check: () => !agentAliveOf(fake) })
		expect({
			locksBefore,
			closes: requestsOf({ fake, method: 'session/close' }).length,
			left: report.left,
			agentAlive: agentAliveOf(fake),
			childAlive: childPid !== undefined && isProcessAlive(childPid),
			locksAfter: lockFilesOf(fake.folder).length,
		}).toEqual({
			locksBefore: 1,
			closes: 1,
			left: [],
			agentAlive: false,
			childAlive: false,
			locksAfter: 0,
		})
	})

	it('E-7: the agent exited, its detached child ignoring TERM stays -> nothing signalled, the child in left with pid and command', async () => {
		const script = scriptOf({
			turns: [
				turnOf({ steps: [{ kind: 'spawn-child', ignoreTerm: true, detached: true }] }),
				turnOf({ end: { kind: 'exit', code: 3 } }),
			],
		})
		const { fake, connection, session } = await openedOf({ kit, script })
		let childPid: number | undefined
		try {
			await session.prompt({ text: 'one', from: 'runner' })
			childPid = childPidOf(fake)
			const outcome = await session.prompt({ text: 'two', from: 'runner' })
			await connection.exited
			const report = await connection.stop()
			expect({
				outcome: outcome.kind,
				childAlive: childPid !== undefined && isProcessAlive(childPid),
				left: report.left.map((each) => ({ pid: each.pid, hasCommand: each.command.length > 0 })),
			}).toEqual({
				outcome: 'exited',
				childAlive: true,
				left: [{ pid: childPid, hasCommand: true }],
			})
		} finally {
			killIfAlive(childPid)
		}
	})

	it('F-4: the agent exited, its recorded same-group child still alive -> alive before stop(), gone after it, left empty', async () => {
		const script = scriptOf({
			turns: [
				turnOf({ steps: [{ kind: 'spawn-child', ignoreTerm: false, detached: false }] }),
				turnOf({ end: { kind: 'exit', code: 3 } }),
			],
		})
		const { fake, connection, session } = await openedOf({ kit, script })
		let childPid: number | undefined
		try {
			await session.prompt({ text: 'one', from: 'runner' })
			childPid = childPidOf(fake)
			await session.prompt({ text: 'two', from: 'runner' })
			await connection.exited
			const aliveBefore = childPid !== undefined && isProcessAlive(childPid)
			const report = await connection.stop()
			const gone = await eventually({
				check: () => childPid === undefined || !isProcessAlive(childPid),
			})
			expect({ aliveBefore, gone, left: report.left }).toEqual({
				aliveBefore: true,
				gone: true,
				left: [],
			})
		} finally {
			killIfAlive(childPid)
		}
	})

	it('E-8: a recorded pid whose start time changed by stop -> never signalled, not in left, the agent stopped', async () => {
		const script = scriptOf({
			turns: [turnOf({ steps: [{ kind: 'spawn-child', ignoreTerm: false, detached: true }] })],
		})
		const fake = kit.fakeOf({ script })
		// the first reading of the child's start time is the real one (the sample), every later one differs (stop)
		let childReadings = 0
		function startTimeOf(pid: number): string | undefined {
			if (pid !== childPidOf(fake)) return processStartTime(pid)
			childReadings += 1
			return childReadings === 1 ? processStartTime(pid) : 'another start time'
		}
		const connection = await kit.start({ fake, startTimeOf })
		const session = await connection.openSession(openOf())
		if ('refusal' in session) throw new Error(session.line)
		let childPid: number | undefined
		try {
			await session.prompt({ text: 'one', from: 'runner' })
			childPid = childPidOf(fake)
			const report = await connection.stop()
			await eventually({ check: () => !agentAliveOf(fake) })
			expect({
				agentAlive: agentAliveOf(fake),
				childAlive: childPid !== undefined && isProcessAlive(childPid),
				left: report.left,
			}).toEqual({ agentAlive: false, childAlive: true, left: [] })
		} finally {
			killIfAlive(childPid)
		}
	})
})

/** 'settled' once the promise settles, 'timeout' after the wait: a hang fails by assertion. */
async function outcomeWithin(params: { promise: Promise<unknown>; milliseconds: number }) {
	let timer: NodeJS.Timeout | undefined
	const timeout = new Promise<'timeout'>((resolve) => {
		timer = setTimeout(() => resolve('timeout'), params.milliseconds)
	})
	try {
		return await Promise.race([params.promise.then(() => 'settled' as const), timeout])
	} finally {
		clearTimeout(timer)
	}
}

/** A grandchild that holds the agent's stdout and stderr, outlives it and ends by itself after four seconds. */
const PIPE_HOLDER = {
	kind: 'spawn-child',
	ignoreTerm: true,
	detached: true,
	inheritStdio: true,
	lifetimeMs: 4_000,
} as const

describe('stop: a grandchild holding the agent pipes', () => {
	it('stop with a detached grandchild holding stdout and stderr -> resolves within a bounded time, the grandchild in left', async () => {
		const script = scriptOf({ turns: [turnOf({ steps: [PIPE_HOLDER] })] })
		const { fake, connection, session } = await openedOf({ kit, script })
		let childPid: number | undefined
		try {
			await session.prompt({ text: 'one', from: 'runner' })
			childPid = childPidOf(fake)
			const stopping = connection.stop()
			const outcome = await outcomeWithin({ promise: stopping, milliseconds: 1_500 })
			const report = outcome === 'settled' ? await stopping : undefined
			expect({
				outcome,
				left: report?.left.map((each) => each.pid),
			}).toEqual({ outcome: 'settled', left: [childPid] })
		} finally {
			killIfAlive(childPid)
		}
	})

	it('the agent exits while a grandchild holds its pipes -> exited resolves within a bounded time', async () => {
		const script = scriptOf({
			turns: [turnOf({ steps: [PIPE_HOLDER] }), turnOf({ end: { kind: 'exit', code: 3 } })],
		})
		const { fake, connection, session } = await openedOf({ kit, script })
		let childPid: number | undefined
		try {
			await session.prompt({ text: 'one', from: 'runner' })
			childPid = childPidOf(fake)
			void session.prompt({ text: 'two', from: 'runner' })
			await expect(
				outcomeWithin({ promise: connection.exited, milliseconds: 1_500 }),
			).resolves.toBe('settled')
		} finally {
			killIfAlive(childPid)
		}
	})
})

describe('the agent exits while a grandchild holds its pipes: every pending request is answered closed', () => {
	it('a prompt in flight when the agent exits -> the outcome is exited within a bounded time', async () => {
		const script = scriptOf({
			turns: [turnOf({ steps: [PIPE_HOLDER], end: { kind: 'exit', code: 3 } })],
		})
		const { fake, session } = await openedOf({ kit, script })
		try {
			const outcome = await valueWithin({
				promise: session.prompt({ text: 'one', from: 'runner' }),
				milliseconds: 1_500,
			})
			expect(outcome === 'timeout' ? outcome : outcome.kind).toBe('exited')
		} finally {
			killIfAlive(childPidOf(fake))
		}
	})

	it('an initialize still pending when the agent exits -> startAgent returns a refusal within a bounded time', async () => {
		const fake = kit.fakeOf({
			script: {
				...LIFECYCLE_SCRIPT,
				initialize: {
					...LIFECYCLE_SCRIPT.initialize,
					exitInstead: { steps: [PIPE_HOLDER], code: 3 },
				},
			},
		})
		try {
			const started = await valueWithin({
				promise: startAgent({
					agent: fake.row,
					cwd: fake.folder,
					stateHome: { environment: { XDG_STATE_HOME: fake.folder } },
				}),
				milliseconds: 1_500,
			})
			expect(started === 'timeout' || !('refusal' in started) ? started : 'a refusal').toBe(
				'a refusal',
			)
		} finally {
			killIfAlive(childPidOf(fake))
		}
	})
})

describe('a session opened while stop is running', () => {
	it('F-1: session-a open with a slow close, a resume of session-b started then stop() -> the late open refused agent-stopped, both sessions closed, no lock left', async () => {
		const fake = kit.fakeOf({ script: { ...LIFECYCLE_SCRIPT, closeAfterMs: 1_000 } })
		const connection = await kit.start({ fake })
		const first = await connection.openSession(openOf())
		if ('refusal' in first) throw new Error(`session not opened: ${first.line}`)

		const late = connection.openSession(openOf({ how: 'resume', sessionId: 'session-b' }))
		const stopped = connection.stop()
		const outcome = await late
		await stopped

		expect({
			late: 'refusal' in outcome ? outcome.refusal : 'opened',
			closed: requestsOf({ fake, method: 'session/close' }).map(function idOf(message) {
				return (message.params as { sessionId: string }).sessionId
			}),
			locks: lockFilesOf(fake.folder).length,
		}).toEqual({ late: 'agent-stopped', closed: ['session-a', 'session-b'], locks: 0 })
	})

	it('F-1b: no other session, a new open started then stop() at once -> refused agent-stopped, no lock left', async () => {
		const fake = kit.fakeOf({ script: LIFECYCLE_SCRIPT })
		const connection = await kit.start({ fake })

		const late = connection.openSession(openOf())
		const stopped = connection.stop()
		const outcome = await late
		await stopped

		expect({
			late: 'refusal' in outcome ? outcome.refusal : 'opened',
			locks: lockFilesOf(fake.folder).length,
		}).toEqual({ late: 'agent-stopped', locks: 0 })
	})
})

describe('nothing opens or runs after the end', () => {
	it('a prompt after close -> never sent to the agent, not ended, the lock stays released', async () => {
		const script = scriptOf({ turns: [turnOf({}), turnOf({})] })
		const { fake, session } = await openedOf({ kit, script })
		await session.prompt({ text: 'one', from: 'runner' })
		await session.close()

		const outcome = await valueWithin({
			promise: session.prompt({ text: 'two', from: 'runner' }),
			milliseconds: 1_500,
		})

		expect({
			outcome: outcome === 'timeout' ? outcome : outcome.kind !== 'ended',
			prompts: promptTextsOf(fake),
			locks: lockFilesOf(fake.folder).length,
		}).toEqual({ outcome: true, prompts: ['one'], locks: 0 })
	})

	it('openSession after stop -> refused as agent-stopped, no session/new sent, no lock left', async () => {
		const fake = kit.fakeOf({ script: LIFECYCLE_SCRIPT })
		const connection = await kit.start({ fake })
		await connection.stop()

		const opened = await connection.openSession(openOf())

		expect({
			refusal: 'refusal' in opened ? opened.refusal : 'opened',
			sessionNews: requestsOf({ fake, method: 'session/new' }).length,
			locks: lockFilesOf(fake.folder).length,
		}).toEqual({ refusal: 'agent-stopped', sessionNews: 0, locks: 0 })
	})
})
