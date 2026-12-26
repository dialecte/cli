/** What the cases of a live session with an unreachable relay do to the state home: its socket, a lock beside it. */
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'

import { sessionLockPath } from '../../factory/runner/session-lock.ts'
import { SESSION } from './runner-verb-run.ts'

import type { StationCase } from './station-case.ts'

const CHILD_WAIT_MILLISECONDS = 5_000

/** Writes a lock of a writer that is gone beside the run's, the run's own lock as its model. */
export function goneLockBeside(run: StationCase): void {
	const stateHome = { environment: { XDG_STATE_HOME: run.home.path } }
	const live = sessionLockPath({ agentId: 'claude-agent-acp', sessionId: SESSION, stateHome })
	const gone = sessionLockPath({
		agentId: 'claude-agent-acp',
		sessionId: 'session-gone',
		stateHome,
	})
	const deadPid = spawnSync(process.execPath, ['-e', '']).pid
	const text = readFileSync(live, 'utf8')
		.replace(SESSION, 'session-gone')
		.replace(`\n${process.pid}\n`, `\n${deadPid}\n`)
	writeFileSync(gone, text)
}

/** Leaves a socket file at `path` that nothing listens at: a child listens there, then is killed outright. */
export async function deadListenerAt(path: string): Promise<void> {
	rmSync(path)
	const script = `require('node:net').createServer().listen(${JSON.stringify(path)}, () => process.send('up'))`
	const child = spawn(process.execPath, ['-e', script], {
		stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
	})
	try {
		await once(child, 'message', { signal: AbortSignal.timeout(CHILD_WAIT_MILLISECONDS) })
		const exited = once(child, 'exit', { signal: AbortSignal.timeout(CHILD_WAIT_MILLISECONDS) })
		child.kill('SIGKILL')
		await exited
	} finally {
		child.kill('SIGKILL')
	}
}
