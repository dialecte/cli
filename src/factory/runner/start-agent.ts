import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import { processStartTime } from '../../lib/process-start-time.ts'
import { createSystemClock } from '../../lib/progress/system-clock.ts'
import { spawnAgent } from './agent-process.ts'
import { capabilitiesOf, expectationFaults } from './capabilities.ts'
import { JSON_RPC_CONNECTION_CLOSED } from './json-rpc.constants.ts'
import { openJsonRpc } from './json-rpc.ts'
import { openSessionOf } from './open-session.ts'
import { processRecordOf } from './process-record.ts'
import { PROFILES } from './profiles/profiles.constants.ts'
import { refusalOf } from './refusal.ts'
import { inboxOf } from './session-inbox.ts'
import { ACP_METHODS, END_WAIT_MILLISECONDS } from './start-agent.constants.ts'
import { exitWithin, stopAgentOf, stopRecordedTree } from './stop-agent.ts'

import type { AgentProcess } from './agent-process.types.ts'
import type { JsonRpcConnection } from './json-rpc.types.ts'
import type { ProcessRecord } from './process-record.types.ts'
import type {
	AgentConnection,
	Clock,
	ExitFact,
	OpenSession,
	PinnedAgent,
	RunnerRefusal,
	RunnerSession,
	StateFolderLocation,
	StopReport,
} from './runner.types.ts'
import type { AgentInbox } from './session-inbox.types.ts'
import type { Initialized, StartAgentParams } from './start-agent.types.ts'

/** Starts a pinned agent: spawn, `initialize`, pin checks (R6-R8, R14, R15). Never `authenticate`. */
export async function startAgent(
	params: StartAgentParams,
): Promise<AgentConnection | RunnerRefusal> {
	const { agent, cwd } = params
	const agentProcess = spawnAgent({ agent, cwd })
	const record = processRecordOf({
		rootPid: agentProcess.pid,
		hasExited: agentProcess.hasExited,
		startTimeOf: params.startTimeOf ?? processStartTime,
	})
	record.sample()
	let fault: string | undefined
	let onFirstFault: ((detail: string) => void) | undefined
	const inbox = inboxOf({
		onFault(each) {
			fault ??= each.detail
			onFirstFault?.(each.detail)
		},
	})
	const rpc = openJsonRpc({
		input: agentProcess.input,
		output: agentProcess.output,
		handlers: inbox.handlers,
	})
	void agentProcess.exited.then(rpc.closeAll)
	const faulted = new Promise<RunnerRefusal>(function waitForFault(resolve) {
		onFirstFault = function refuse(detail) {
			resolve(refusalOf({ refusal: 'protocol-mismatch', detail }))
		}
		if (fault !== undefined) onFirstFault(fault)
	})

	const initialized = await Promise.race([
		initializeOf({ agent, rpc, exited: agentProcess.exited }),
		faulted,
	])
	if ('refusal' in initialized) {
		rpc.end()
		await stopRecordedTree({ process: agentProcess, record })
		return initialized
	}
	return connectionOf({
		agent,
		cwd,
		stateHome: params.stateHome,
		process: agentProcess,
		record,
		clock: params.clock ?? createSystemClock(),
		rpc,
		inbox,
		...initialized,
	})
}

/** `initialize` and the pin checks over its answer: protocol, adapter version, expected capabilities. */
async function initializeOf(params: {
	agent: PinnedAgent
	rpc: JsonRpcConnection
	exited: Promise<ExitFact>
}): Promise<Initialized | RunnerRefusal> {
	const { agent, rpc, exited } = params
	const answer = await rpc.request({
		method: ACP_METHODS.initialize,
		params: { protocolVersion: agent.protocolVersion, clientCapabilities: {} },
	})
	if ('error' in answer) {
		const exit =
			answer.error.code === JSON_RPC_CONNECTION_CLOSED
				? await exitWithin({ exited, milliseconds: END_WAIT_MILLISECONDS })
				: undefined
		return exit === undefined
			? refusalOf({ refusal: 'protocol-mismatch', detail: answer.error.message })
			: refusalOf({ refusal: 'agent-exited', detail: exitDetailOf({ exit }) })
	}
	const result = isRecord(answer.result) ? answer.result : {}
	if (result.protocolVersion !== agent.protocolVersion)
		return refusalOf({
			refusal: 'protocol-mismatch',
			detail: `expected ${agent.protocolVersion}, got ${String(result.protocolVersion)}`,
		})
	const info = isRecord(result.agentInfo) ? result.agentInfo : {}
	if (info.version !== agent.adapterVersion)
		return refusalOf({
			refusal: 'agent-version-mismatch',
			detail: `expected ${agent.adapterVersion}, got ${String(info.version)}`,
		})
	const capabilities = capabilitiesOf({
		agentCapabilities: result.agentCapabilities,
		profile: PROFILES[agent.profile],
	})
	const [drifted] = expectationFaults({ expects: agent.expects, capabilities })
	if (drifted !== undefined) return drifted
	return {
		capabilities,
		agentInfo: { name: typeof info.name === 'string' ? info.name : '', version: info.version },
		signIn: signInOf({ result }),
	}
}

/** What an agent that exited during `initialize` left: its code, its signal, the tail of its stderr. */
function exitDetailOf(params: { exit: ExitFact }): string {
	const { code, signal, stderrTail } = params.exit
	const tail = stderrTail.trim()
	return `code ${code ?? 'none'}, signal ${signal ?? 'none'}, stderr: ${tail === '' ? 'none' : tail}`
}

/** The agent's own sign-in methods by name, as `initialize` advertised them. */
function signInOf(params: { result: Record<string, unknown> }): string {
	const methods = Array.isArray(params.result.authMethods) ? params.result.authMethods : []
	return methods
		.flatMap(function nameOf(method: unknown) {
			return isRecord(method) && typeof method.name === 'string' ? [method.name] : []
		})
		.join(', ')
}

function connectionOf(
	params: {
		agent: PinnedAgent
		cwd: string
		stateHome?: StateFolderLocation
		process: AgentProcess
		record: ProcessRecord
		clock: Clock
		rpc: JsonRpcConnection
		inbox: AgentInbox
	} & Initialized,
): AgentConnection {
	const {
		agent,
		cwd,
		stateHome,
		process: agentProcess,
		record,
		clock,
		rpc,
		inbox,
		capabilities,
		agentInfo,
		signIn,
	} = params

	const sessions: RunnerSession[] = []
	/** The stop runs once: a second call, or the cleanup after a fault, gets the first one's report. */
	let stopping: Promise<StopReport> | undefined
	function stop(): Promise<StopReport> {
		stopping ??= stopAgentOf({ sessions, rpc, process: agentProcess, record })
		return stopping
	}

	/** A call, not a read of `stopping`: no narrowing carries across the await in `openSession`. */
	function hasStopped(): boolean {
		return stopping !== undefined
	}
	function stoppedRefusal(): RunnerRefusal {
		return refusalOf({ refusal: 'agent-stopped', detail: `${agent.id} was stopped` })
	}

	async function openSession(open: OpenSession): Promise<RunnerSession | RunnerRefusal> {
		if (hasStopped()) return stoppedRefusal()
		const opened = await openSessionOf({
			open,
			context: {
				agent,
				cwd,
				rpc,
				capabilities,
				signIn,
				stateHome,
				inbox,
				exited: agentProcess.exited,
				clock,
				sampleTree: record.sample,
				stopAgent: stop,
			},
		})
		if (hasStopped()) {
			if (!('refusal' in opened)) await opened.close()
			return stoppedRefusal()
		}
		if ('refusal' in opened) return opened
		sessions.push(opened)
		return opened
	}

	return { agent, capabilities, agentInfo, openSession, stop, exited: agentProcess.exited }
}
