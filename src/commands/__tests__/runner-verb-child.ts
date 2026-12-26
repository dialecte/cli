/** The real cli run as a child process over a run's state home, which a case can stop and continue. */
import { spawn } from 'node:child_process'
import { once } from 'node:events'

import { CLI_SOURCE } from '../../../test/cli-floor-workspace.constants.ts'

import type { StationCase } from './station-case.ts'

export type VerbChild = {
	stdout(): string[]
	stderr(): string[]
	stop(): void
	resume(): void
	/** The exit code, once the streams are closed. */
	exited: Promise<number | null>
	kill(): void
}

function linesOf(text: string): string[] {
	return text.split('\n').filter((line) => line !== '')
}

/** Starts `dialecte runner <argv>` from the lot's worktree. */
export function verbChildOf(params: { run: StationCase; argv: string[] }): VerbChild {
	const child = spawn(process.execPath, [CLI_SOURCE, 'runner', ...params.argv], {
		cwd: params.run.lot.worktree,
		env: { ...process.env, XDG_STATE_HOME: params.run.home.path },
		stdio: ['ignore', 'pipe', 'pipe'],
	})
	let out = ''
	let err = ''
	child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
		out += chunk
	})
	child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
		err += chunk
	})
	return {
		stdout: () => linesOf(out),
		stderr: () => linesOf(err),
		stop: () => child.kill('SIGSTOP'),
		resume: () => child.kill('SIGCONT'),
		exited: once(child, 'close').then(([code]) => code as number | null),
		kill: () => {
			child.kill('SIGKILL')
		},
	}
}
