/**
 * `dialecte runner run` as a real child process over a scratch lot, the fake agent standing on its PATH as the pinned
 * Claude adapter, so a case can close the pipe the child prints into.
 */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmodSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { CLI_SOURCE } from '../../../test/cli-floor-workspace.constants.ts'
import { PINNED_AGENTS } from '../../factory/runner/pinned-agents.constants.ts'
import { DIALECTE_RUNNER_AGENT_ENV } from '../../factory/runner/station/run-station.constants.ts'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type { FakeAgent } from '../../factory/runner/__tests__/fake-agent-row.ts'

/** The streams of the child a case can close. */
export type ChildStream = 'stdout' | 'stderr'

export type RunChildProcess = {
	/** What the child printed on the stream so far. */
	text(stream: ChildStream): string
	/** Closes the reading end of the stream: the child's next write on it fails with a broken pipe. */
	close(stream: ChildStream): void
	hasExited(): boolean
	/** The exit code, null when a signal ended it. */
	exited: Promise<number | null>
	kill(): void
}

/** The version the shipped row pins, which the fake's script has to answer. */
export const PINNED_VERSION = PINNED_AGENTS[0]?.adapterVersion ?? ''

function quoted(word: string): string {
	return `'${word.replaceAll("'", "'\\''")}'`
}

/** Writes the fake as an executable of the pinned command's name in its own folder. */
function shimOf(fake: FakeAgent): void {
	const command = PINNED_AGENTS[0]?.command ?? ''
	const env = Object.entries(fake.row.env).map(([name, value]) => `${name}=${quoted(value)}`)
	const words = [fake.row.command, ...fake.row.args].map(quoted)
	const path = join(fake.folder, command)
	writeFileSync(path, `#!/bin/sh\nexec env ${env.join(' ')} ${words.join(' ')}\n`)
	chmodSync(path, 0o755)
}

/** The environment of this process, without the mark that makes a cli refuse to run inside a runner agent. */
function outsideRunnerEnv(): NodeJS.ProcessEnv {
	const env = { ...process.env }
	delete env[DIALECTE_RUNNER_AGENT_ENV]
	return env
}

/** Starts `dialecte runner <argv>` from the lot's main checkout. */
export function runChildOf(params: {
	lot: StationLot
	fake: FakeAgent
	stateHome: string
	argv: string[]
}): RunChildProcess {
	shimOf(params.fake)
	const child = spawn(process.execPath, [CLI_SOURCE, 'runner', ...params.argv], {
		cwd: params.lot.cwd,
		env: {
			...outsideRunnerEnv(),
			XDG_STATE_HOME: params.stateHome,
			PATH: `${params.fake.folder}${delimiter}${process.env.PATH ?? ''}`,
		},
		stdio: ['ignore', 'pipe', 'pipe'],
	})
	const said = { stdout: '', stderr: '' }
	for (const stream of ['stdout', 'stderr'] as const) {
		child[stream].setEncoding('utf8').on('data', (chunk: string) => {
			said[stream] += chunk
		})
	}
	let hasExited = false
	const exited = once(child, 'close').then(([code]) => {
		hasExited = true
		return code as number | null
	})
	return {
		text: (stream) => said[stream],
		close: (stream) => {
			child[stream].destroy()
		},
		hasExited: () => hasExited,
		exited,
		kill: () => {
			child.kill('SIGKILL')
		},
	}
}
