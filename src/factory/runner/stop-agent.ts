import { processGroupOf } from './process-record.ts'
import { END_WAIT_MILLISECONDS } from './start-agent.constants.ts'

import type { AgentProcess } from './agent-process.types.ts'
import type { JsonRpcConnection } from './json-rpc.types.ts'
import type { ProcessRecord, RecordedProcess } from './process-record.types.ts'
import type { CloseReport, ExitFact, StopReport } from './runner.types.ts'

/**
 * Brings an agent down (design SO4-A section 4): each open session closed and its lock released, stdin ended. While
 * the child runs, the tree is sampled once more and only the recorded pids that still have their recorded start time
 * go to the signal, with the group: a reused pid is never signalled. After the child exited on its own, only recorded
 * pids alive with their start time in its group are signalled (one proves the group ours). After its exit has been
 * awaited, the recorded pids still alive with their start time are reported in `left`, never chased. A process started
 * and orphaned within one turn (spawned and re-parented between two samples) is never recorded, so it is neither
 * signalled nor in `left`; this is by design: only recorded processes are provably ours.
 */
export async function stopAgentOf(params: {
	sessions: readonly { close(): Promise<CloseReport> }[]
	rpc: JsonRpcConnection
	process: AgentProcess
	record: ProcessRecord
}): Promise<StopReport> {
	const { sessions, rpc, process: agent, record } = params
	if (!agent.hasExited()) {
		record.sample()
		await Promise.all(sessions.map((session) => session.close()))
	}
	rpc.end()
	await exitWithin({ exited: agent.exited, milliseconds: END_WAIT_MILLISECONDS })
	const left = await stopRecordedTree({ process: agent, record })
	return { left }
}

/**
 * Stops the tree while the child runs, waits for its exit, then lists the recorded processes that survived. The
 * sample, the start-time filter and the signal follow one another without a wait.
 */
export async function stopRecordedTree(params: {
	process: AgentProcess
	record: ProcessRecord
}): Promise<StopReport['left']> {
	const { process: agent, record } = params
	if (!agent.hasExited()) record.sample()
	const ours = agent.hasExited() ? alivePidsInGroup({ record, group: agent.pid }) : record.alive()
	await agent.stopTree({ pids: ours.map((each) => each.pid) })
	await agent.exited
	return record.alive().map(({ pid, command }) => ({ pid, command }))
}

/**
 * After the agent's exit: the recorded processes still alive with their start time that sit in the agent's own
 * group. One of them proves the group is still ours; with none, nothing is signalled (the group id may be reused).
 */
function alivePidsInGroup(params: {
	record: ProcessRecord
	group: number | undefined
}): readonly RecordedProcess[] {
	const { record, group } = params
	return group === undefined
		? []
		: record.alive().filter((each) => processGroupOf({ pid: each.pid }) === group)
}

/** Waits for the agent's exit, at most that long: its exit fact, or undefined when it is still running then. */
export async function exitWithin(params: {
	exited: Promise<ExitFact>
	milliseconds: number
}): Promise<ExitFact | undefined> {
	let timer: NodeJS.Timeout | undefined
	const waited = new Promise<undefined>(function waitOut(resolve) {
		timer = setTimeout(function elapsed() {
			resolve(undefined)
		}, params.milliseconds)
	})
	try {
		return await Promise.race([params.exited, waited])
	} finally {
		clearTimeout(timer)
	}
}
