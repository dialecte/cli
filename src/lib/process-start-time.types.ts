/** What to run to read a process's start time, and how: the command, its arguments and the spawn options. */
export type StartTimeCommand = {
	command: string
	args: string[]
	options: {
		encoding: 'utf8'
		env?: NodeJS.ProcessEnv
		windowsHide: boolean
		timeout: number
	}
}

/** What running a start time command answers: its exit status (null when killed) and what it printed. */
export type StartTimeRun = { status: number | null; stdout: string }
