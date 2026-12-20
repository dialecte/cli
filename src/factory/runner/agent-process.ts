import { spawn } from 'node:child_process'

import { watchProcessGroup } from '../../lib/progress/interrupt-forwarding.ts'
import { stopProcessTree } from '../../lib/progress/process-tree.ts'
import { KILL_GRACE_MILLISECONDS } from '../../lib/progress/progress.constants.ts'
import { STDERR_DRAIN_MILLISECONDS, STDERR_TAIL_CHARACTERS } from './start-agent.constants.ts'

import type { AgentProcess, SpawnAgentParams } from './agent-process.types.ts'
import type { ExitFact } from './runner.types.ts'

/** Spawns the row's command as its own process-group leader, its env the parent's with the row's over it (R21). */
export function spawnAgent(params: SpawnAgentParams): AgentProcess {
	const { agent, cwd } = params
	const child = spawn(agent.command, [...agent.args], {
		cwd,
		stdio: ['pipe', 'pipe', 'pipe'],
		env: { ...process.env, ...agent.env },
		detached: true,
	})
	const { pid } = child
	const release =
		pid === undefined
			? undefined
			: watchProcessGroup({ group: pid, grace: KILL_GRACE_MILLISECONDS })
	let stderrTail = ''
	child.stderr.setEncoding('utf8')
	child.stderr.on('data', function keepTail(text: string) {
		stderrTail = (stderrTail + text).slice(-STDERR_TAIL_CHARACTERS)
	})
	child.stdin.on('error', function ignoreWriteError() {})

	const exited = new Promise<ExitFact>(function waitForExit(resolve) {
		child.on('error', function onSpawnError(error) {
			release?.()
			resolve({ code: null, signal: null, stderrTail: error.message })
		})
		child.on('exit', function onExit(code, signal) {
			release?.()
			void drained({ stream: child.stderr }).then(function settle() {
				resolve({ code, signal, stderrTail })
			})
		})
	})

	function hasExited(): boolean {
		return child.exitCode !== null || child.signalCode !== null
	}

	async function stopTree(each: { pids: readonly number[] }): Promise<ExitFact> {
		// a child that already left is signalled only through recorded pids the caller proved alive in its group
		if (pid !== undefined && (!hasExited() || each.pids.length > 0)) {
			await stopProcessTree({ pids: each.pids, group: pid })
		}
		return exited
	}

	return { pid, input: child.stdout, output: child.stdin, exited, hasExited, stopTree }
}

/** Resolves when the stream has ended or closed, or after the drain wait: a grandchild holding the pipe never hangs it. */
function drained(params: { stream: NodeJS.ReadableStream }): Promise<void> {
	const { stream } = params
	return new Promise<void>(function waitForDrain(resolve) {
		const timer = setTimeout(resolve, STDERR_DRAIN_MILLISECONDS)
		function done(): void {
			clearTimeout(timer)
			resolve()
		}
		stream.once('end', done)
		stream.once('close', done)
	})
}
