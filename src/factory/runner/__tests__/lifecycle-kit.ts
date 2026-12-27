/** What the session lifecycle cases share (design SO4-A cases B-5 to B-12): one whole script, a request builder, a kit that starts and cleans up fakes. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { RUN_BUDGET } from '../run-budget.constants.ts'
import { startAgent } from '../start-agent.ts'
import { fakeAgentOf, FAKE_ADAPTER_VERSION, FAKE_PROTOCOL_VERSION } from './fake-agent-row.ts'

import type { AgentConnection, Clock, OpenSession, PinnedAgent } from '../runner.types.ts'
import type { SessionConfig } from '../session-options.types.ts'
import type { FakeAcpScript } from './fake-acp-script.types.ts'
import type { FakeAgent } from './fake-agent-row.ts'

/** A whole script: every capability, three models (`model-b` with an effort option), an agent starting in another mode. */
export const LIFECYCLE_SCRIPT: FakeAcpScript = {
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
	loggedEnvKeys: [],
	session: {
		sessionId: 'session-a',
		models: [
			{ value: 'model-a' },
			{ value: 'model-b', effort: { values: ['default', 'high', 'low'], current: 'low' } },
			{ value: 'model-fast' },
		],
		model: 'model-a',
		modes: ['default', 'acceptEdits'],
		mode: 'acceptEdits',
	},
	turns: [],
	answerClose: true,
}

/** The same agent without `session/close`. */
export const LIFECYCLE_SCRIPT_WITHOUT_CLOSE: FakeAcpScript = {
	...LIFECYCLE_SCRIPT,
	initialize: {
		...LIFECYCLE_SCRIPT.initialize,
		agentCapabilities: {
			loadSession: true,
			mcpCapabilities: { http: true, sse: false },
			sessionCapabilities: { resume: {}, list: {} },
		},
	},
	answerClose: false,
}

export const LIFECYCLE_CONFIG: SessionConfig = {
	access: 'read',
	writeRoots: [],
	sandbox: 'none',
	mcpServers: [],
	allow: [],
	deny: [],
}

/** An open request for a session of `model-b`; `effort` and `config` change what the case asks. */
export function openOf(
	params: {
		how?: 'new' | 'resume' | 'load'
		sessionId?: string
		model?: string
		effort?: string
		config?: Partial<SessionConfig>
	} = {},
): OpenSession {
	const { how = 'new', sessionId = 'session-a', model = 'model-b', effort, config } = params
	return {
		...(how === 'new' ? { how } : { how, sessionId }),
		config: { ...LIFECYCLE_CONFIG, ...config },
		resolved: { tier: 'standard', model, ...(effort === undefined ? {} : { effort }) },
		requires: [],
		budget: RUN_BUDGET,
		permissionRule: function rejectAll() {
			return { decision: 'reject' }
		},
	}
}

/** The messages the fake received for one method, in order. */
export function requestsOf(params: { fake: FakeAgent; method: string }) {
	return params.fake.received().filter(function isMethod(message) {
		return message.method === params.method
	})
}

/** The `{ configId, value }` of each `session/set_config_option` the fake received, in order. */
export function configRequestsOf(fake: FakeAgent): readonly { configId: string; value: string }[] {
	return requestsOf({ fake, method: 'session/set_config_option' }).map(function paramsOf(message) {
		const { configId, value } = message.params as { configId: string; value: string }
		return { configId, value }
	})
}

/** The folder that holds the session locks under a state folder. */
export function lockFolderOf(stateFolder: string): string {
	return join(stateFolder, 'dialecte', 'runner', 'sessions')
}

/** The lock files under a state folder; none when the folder does not exist. */
export function lockFilesOf(stateFolder: string): readonly string[] {
	const folder = lockFolderOf(stateFolder)
	return existsSync(folder)
		? readdirSync(folder).filter(function isLock(name) {
				return name.endsWith('.lock')
			})
		: []
}

/** Starts fakes as claude-code rows and stops everything in `cleanup`. */
export function lifecycleKitOf() {
	const fakes: FakeAgent[] = []
	const connections: AgentConnection[] = []

	function fakeOf(
		params: { script?: FakeAcpScript; rowId?: string; profile?: PinnedAgent['profile'] } = {},
	): FakeAgent {
		const fake = fakeAgentOf({
			script: params.script ?? LIFECYCLE_SCRIPT,
			rowOverrides: {
				profile: params.profile ?? 'claude-code',
				...(params.rowId ? { id: params.rowId } : {}),
			},
		})
		fakes.push(fake)
		return fake
	}

	/** Starts the fake's agent, its locks under `stateFolder` (default the fake's own folder). */
	async function start(params: {
		fake: FakeAgent
		stateFolder?: string
		startTimeOf?: (pid: number) => string | undefined
		clock?: Clock
	}): Promise<AgentConnection> {
		const { fake } = params
		const started = await startAgent({
			agent: fake.row,
			cwd: fake.folder,
			stateHome: { environment: { XDG_STATE_HOME: params.stateFolder ?? fake.folder } },
			...(params.startTimeOf === undefined ? {} : { startTimeOf: params.startTimeOf }),
			...(params.clock === undefined ? {} : { clock: params.clock }),
		})
		if ('refusal' in started) throw new Error(`fake agent not started: ${started.line}`)
		connections.push(started)
		return started
	}

	async function cleanup(): Promise<void> {
		await Promise.allSettled(connections.splice(0).map((connection) => connection.stop()))
		fakes.splice(0).forEach((fake) => fake.dispose())
	}

	return { fakeOf, start, cleanup }
}
