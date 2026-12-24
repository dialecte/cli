import { spawnSync } from 'node:child_process'

import { START_TIME_READ_TIMEOUT_MS } from './pid-lock.constants.ts'

import type { StartTimeCommand, StartTimeRun } from './process-start-time.types.ts'

/**
 * When the process with this pid started, as the platform's reader prints it (`ps` `lstart` in the C locale and in
 * UTC, or an ISO text on win32, so a reader in another time zone reads the same text); undefined when no process
 * holds the pid, the reader cannot tell or it does not answer in time. Two processes that held the same pid one
 * after the other differ here.
 */
export function processStartTime(pid: number): string | undefined {
	return readStartTime({ pid, platform: process.platform, run: runStartTimeCommand })
}

/** Runs the command with `spawnSync`; a spawn error or a timeout answers a null status, a missing output an empty one. */
function runStartTimeCommand(reader: StartTimeCommand): StartTimeRun {
	const result = spawnSync(reader.command, reader.args, reader.options)
	return { status: result.status, stdout: result.stdout ?? '' }
}

/**
 * Whether a start time reader exists to run: spawns it once; false only when its program is missing (`ENOENT`), true for
 * any other answer, a failure to read this pid included.
 */
export function startTimesReadable(): boolean {
	const { command, args, options } = startTimeReaderOf({
		platform: process.platform,
		pid: process.pid,
	})
	const result = spawnSync(command, args, options)
	return (result.error as NodeJS.ErrnoException | undefined)?.code !== 'ENOENT'
}

/** This process's own start time cached once read (`undefined` inside when `ps` could not tell); unread until the first ask. */
let ownStart: { started: string | undefined } | undefined

/**
 * This process's start time as `processStartTime` reads it, asked once per process (it never changes while the
 * process runs); `read` replaces `processStartTime` for the first ask only (a test's seam).
 */
export function ownProcessStartTime(params?: {
	read?: (pid: number) => string | undefined
}): string | undefined {
	ownStart ??= { started: (params?.read ?? processStartTime)(process.pid) }
	return ownStart.started
}

/** The command that reads the start time of `pid` on `platform`, its arguments and spawn options. */
export function startTimeReaderOf(params: {
	platform: NodeJS.Platform
	pid: number
}): StartTimeCommand {
	const { platform, pid } = params
	if (platform === 'win32') {
		return {
			command: 'powershell.exe',
			args: [
				'-NoProfile',
				'-NonInteractive',
				'-Command',
				`(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`,
			],
			options: { encoding: 'utf8', windowsHide: true, timeout: START_TIME_READ_TIMEOUT_MS },
		}
	}
	return {
		command: 'ps',
		args: ['-o', 'lstart=', '-p', String(pid)],
		options: {
			encoding: 'utf8',
			env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' },
			windowsHide: true,
			timeout: START_TIME_READ_TIMEOUT_MS,
		},
	}
}

/** The start time a reader's `status` and `stdout` hold: the trimmed text, undefined on a failure or no text. */
export function startTimeOfOutput(params: {
	status: number | null
	stdout: string
}): string | undefined {
	if (params.status !== 0) return undefined
	const started = params.stdout.trim()
	return started === '' ? undefined : started
}

/** A read-through cache of `read` per pid (a pid's start never changes while it lives); `read` is `processStartTime` by default. */
export function startTimeMemo(params?: {
	read?: (pid: number) => string | undefined
}): (pid: number) => string | undefined {
	const read = params?.read ?? processStartTime
	const known = new Map<number, string | undefined>()
	return function memoStartTime(pid: number): string | undefined {
		if (!known.has(pid)) known.set(pid, read(pid))
		return known.get(pid)
	}
}

/** The start time of `pid` on `platform`: its reader's command, run by `run`, its output read (undefined on a failure). */
export function readStartTime(params: {
	pid: number
	platform: NodeJS.Platform
	run: (command: StartTimeCommand) => StartTimeRun
}): string | undefined {
	const { pid, platform, run } = params
	return startTimeOfOutput(run(startTimeReaderOf({ platform, pid })))
}
