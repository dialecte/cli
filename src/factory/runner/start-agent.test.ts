/**
 * Agent start over ACP (design SO4-A section 3, cases B-1 to B-4; also the ndjson framing of `json-rpc.ts`, which
 * `startAgent` drives): the row's env merged over the parent's, no fs or terminal advertised; another protocol, version
 * or capability set refused with the process gone; an agent asking for sign-in refused naming it, no `authenticate`.
 */
import { join } from 'node:path'

import { isProcessAlive } from '../../lib/process-alive.ts'
import {
	fakeAgentOf,
	FAKE_ADAPTER_VERSION,
	FAKE_PROTOCOL_VERSION,
} from './__tests__/fake-agent-row.ts'
import { refusalOf } from './refusal.ts'
import { RUN_BUDGET } from './run-budget.constants.ts'
import { startAgent } from './start-agent.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FakeAcpScript } from './__tests__/fake-acp-script.types.ts'
import type { FakeAgent } from './__tests__/fake-agent-row.ts'
import type { AgentConnection, OpenSession, RunnerRefusal } from './runner.types.ts'

/** A whole script: an agent offering every optional capability, one model, no turns. */
const SCRIPT: FakeAcpScript = {
	initialize: {
		protocolVersion: FAKE_PROTOCOL_VERSION,
		agentInfo: { name: 'agent-a-acp', version: FAKE_ADAPTER_VERSION },
		agentCapabilities: {
			loadSession: true,
			mcpCapabilities: { http: true, sse: false },
			sessionCapabilities: { resume: {}, close: {}, list: {} },
		},
		authMethods: [],
	},
	loggedEnvKeys: ['CLAUDE_AGENT_ACP_PROTOCOL', 'PERSON_A_SETTING', 'HOME', 'PATH'],
	session: {
		sessionId: 'session-a',
		models: [{ value: 'model-a' }],
		model: 'model-a',
		modes: ['default'],
		mode: 'default',
	},
	turns: [],
	answerClose: true,
}

/** Everything but `resume` in the capabilities, for a row that expects it. */
const SCRIPT_WITHOUT_RESUME: FakeAcpScript = {
	...SCRIPT,
	initialize: {
		...SCRIPT.initialize,
		agentCapabilities: {
			loadSession: true,
			mcpCapabilities: { http: true, sse: false },
			sessionCapabilities: { close: {}, list: {} },
		},
	},
}

const SIGN_IN_NAME = 'Sign in to Agent A'

/** An agent that asks for its own sign-in when a session is created. */
const SCRIPT_REQUIRING_SIGN_IN: FakeAcpScript = {
	...SCRIPT,
	initialize: { ...SCRIPT.initialize, authMethods: [{ id: 'agent-a-login', name: SIGN_IN_NAME }] },
	session: { ...SCRIPT.session, authRequiredOnNew: SIGN_IN_NAME },
}

const OPEN_NEW_SESSION: OpenSession = {
	how: 'new',
	config: {
		access: 'read',
		writeRoots: [],
		sandbox: 'none',
		mcpServers: [],
		allow: [],
		deny: [],
	},
	resolved: { tier: 'standard', model: 'model-a' },
	requires: [],
	budget: RUN_BUDGET,
	permissionRule: function rejectAll() {
		return { decision: 'reject' }
	},
}

const fakes: FakeAgent[] = []
const connections: AgentConnection[] = []

/** A fake agent kept for the case's cleanup. */
function fakeOf(params: Parameters<typeof fakeAgentOf>[0]): FakeAgent {
	const fake = fakeAgentOf(params)
	fakes.push(fake)
	return fake
}

/** Starts the fake's agent from its row, in the fake's own folder. */
function startFake(fake: FakeAgent): ReturnType<typeof startAgent> {
	return startAgent({
		agent: fake.row,
		cwd: fake.folder,
		stateHome: { environment: { XDG_STATE_HOME: fake.folder } },
	})
}

afterEach(async () => {
	vi.unstubAllEnvs()
	await Promise.allSettled(connections.splice(0).map((connection) => connection.stop()))
	fakes.splice(0).forEach((fake) => fake.dispose())
})

describe('startAgent: a pinned agent started from its row', () => {
	it('answers its pins -> a connection with its capabilities, the row env merged over the parent env, no fs or terminal advertised', async () => {
		vi.stubEnv('PERSON_A_SETTING', 'from-parent')
		const fake = fakeOf({
			script: SCRIPT,
			rowOverrides: {
				env: { CLAUDE_AGENT_ACP_PROTOCOL: 'v1', PERSON_A_SETTING: 'from-row' },
				expects: ['load', 'resume', 'close', 'list'],
			},
		})
		const started = startFake(fake)

		await expect(started).resolves.toMatchObject({
			agent: fake.row,
			agentInfo: { name: 'agent-a-acp', version: FAKE_ADAPTER_VERSION },
			capabilities: {
				load: true,
				resume: true,
				close: true,
				list: true,
				mcpHttp: true,
				mcpSse: false,
				sandbox: false,
			},
		})
		const connection = (await started) as AgentConnection
		connections.push(connection)

		const [start] = fake.log()
		expect(start).toMatchObject({
			kind: 'start',
			env: {
				CLAUDE_AGENT_ACP_PROTOCOL: 'v1',
				PERSON_A_SETTING: 'from-row',
				HOME: process.env.HOME,
				PATH: process.env.PATH,
			},
		})
	})

	it('sends initialize with the row protocol version and no fs or terminal capability, and never authenticate', async () => {
		const fake = fakeOf({
			script: { ...SCRIPT, initialize: { ...SCRIPT.initialize, protocolVersion: 7 } },
			rowOverrides: { protocolVersion: 7 },
		})
		const started = startFake(fake)

		await expect(started).resolves.toHaveProperty('capabilities')
		const connection = (await started) as AgentConnection
		connections.push(connection)

		const [initialize] = fake.received()
		expect(initialize).toMatchObject({
			method: 'initialize',
			params: { protocolVersion: 7 },
		})
		const { clientCapabilities } = (initialize as { params: { clientCapabilities?: object } })
			.params
		expect(clientCapabilities ?? {}).not.toHaveProperty('fs')
		expect(clientCapabilities ?? {}).not.toHaveProperty('terminal')
		expect(fake.received().map((message) => message.method)).not.toContain('authenticate')
	})
})

describe('startAgent: another protocol, version or capability set', () => {
	it.each<{ name: string; script: FakeAcpScript; refusal: RunnerRefusal['refusal'] }>([
		{
			name: 'protocol 2 -> protocol-mismatch',
			script: {
				...SCRIPT,
				initialize: {
					...SCRIPT.initialize,
					protocolVersion: 2,
					agentInfo: { name: 'agent-a-acp', version: '0.118.1' },
				},
			},
			refusal: 'protocol-mismatch',
		},
		{
			name: 'version 0.118.2 -> agent-version-mismatch',
			script: {
				...SCRIPT,
				initialize: {
					...SCRIPT.initialize,
					agentInfo: { name: 'agent-a-acp', version: '0.118.2' },
				},
			},
			refusal: 'agent-version-mismatch',
		},
		{
			name: 'no agentInfo -> agent-version-mismatch',
			script: { ...SCRIPT, initialize: { ...SCRIPT.initialize, agentInfo: undefined } },
			refusal: 'agent-version-mismatch',
		},
	])('$name, the process gone', async ({ script, refusal }) => {
		const fake = fakeOf({ script, rowOverrides: { adapterVersion: '0.118.1' } })
		const started = startFake(fake)

		await expect(started).resolves.toMatchObject({ refusal })
		expect(isProcessAlive(fake.pid() ?? 0)).toBe(false)
	})

	it('a row expecting resume, an agent without it -> agent-drifted naming resume, the process gone', async () => {
		const fake = fakeOf({ script: SCRIPT_WITHOUT_RESUME, rowOverrides: { expects: ['resume'] } })
		const started = startFake(fake)

		await expect(started).resolves.toEqual(
			refusalOf({ refusal: 'agent-drifted', detail: 'resume' }),
		)
		expect(isProcessAlive(fake.pid() ?? 0)).toBe(false)
	})
})

/** The fake's own row. */
function sameRow(fake: FakeAgent): FakeAgent['row'] {
	return fake.row
}

/** The fake's row with a command that does not exist. */
function missingCommandRow(fake: FakeAgent): FakeAgent['row'] {
	return { ...fake.row, command: join(fake.folder, 'missing-agent') }
}

describe('startAgent: an agent that exits while initialize is pending', () => {
	it.each<{
		name: string
		rowOf: (fake: FakeAgent) => FakeAgent['row']
		started: boolean
		script: FakeAcpScript
		refusal: string
		line: unknown
	}>([
		{
			name: 'F-2a: stderr then exit 3 -> agent-exited with the code, no signal and the stderr tail',
			rowOf: sameRow,
			started: true,
			script: {
				...SCRIPT,
				initialize: {
					...SCRIPT.initialize,
					exitInstead: {
						steps: [
							{ kind: 'stderr', text: 'agent-a cannot start' },
							{ kind: 'pause', milliseconds: 50 },
						],
						code: 3,
					},
				},
			},
			refusal: 'agent-exited',
			line: 'the agent exited before it answered initialize: code 3, signal none, stderr: agent-a cannot start',
		},
		{
			name: 'F-2b: a command that does not exist -> agent-exited naming the missing command',
			rowOf: missingCommandRow,
			started: false,
			script: SCRIPT,
			refusal: 'agent-exited',
			line: expect.stringContaining('ENOENT'),
		},
	])('$name', async ({ rowOf, started: wasStarted, script, refusal, line }) => {
		const fake = fakeOf({ script })
		const started = await startAgent({
			agent: rowOf(fake),
			cwd: fake.folder,
			stateHome: { environment: { XDG_STATE_HOME: fake.folder } },
		})

		expect(
			'refusal' in started ? { refusal: started.refusal, line: started.line } : 'started',
		).toEqual({
			refusal,
			line,
		})
		const pid = fake.pid()
		expect({
			started: pid !== undefined,
			alive: pid === undefined ? false : isProcessAlive(pid),
		}).toEqual({ started: wasStarted, alive: false })
	})
})

// Step 2's `openSession` only sends `session/new` and maps `-32000` to sign-in-needed; step 3 moves it into
// `open-session.ts`, where B-9 pins the other errors.
describe('startAgent: an agent asking for sign-in', () => {
	it('auth required on session/new -> sign-in-needed naming the agent sign-in, no authenticate sent', async () => {
		const fake = fakeOf({ script: SCRIPT_REQUIRING_SIGN_IN })
		const started = startFake(fake)

		await expect(started).resolves.toHaveProperty('openSession')
		const connection = (await started) as AgentConnection
		connections.push(connection)
		const opened = connection.openSession(OPEN_NEW_SESSION)

		await expect(opened).resolves.toMatchObject({
			refusal: 'sign-in-needed',
			line: expect.stringContaining(SIGN_IN_NAME),
		})
		const methods = fake.received().map((message) => message.method)
		expect(methods).toContain('session/new')
		expect(methods).not.toContain('authenticate')
	})
})
