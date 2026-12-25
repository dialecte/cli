/** The file of the run lock, in the folder that guards what the run writes (a lot's folder, a hand-over folder, a git folder). */
export const RUN_LOCK_FILE = 'run.lock'

/** The lines of the run lock: `{name}` what is busy, `{pid}` and `{started}` its holder, `{lock}` the lock file. */
export const RUN_LOCK_LINES = {
	busy: '{name} is busy: process {pid} (started {started}) is running a record verb on it; wait for it or stop it (kill {pid}), then run this again',
	busyUnconfirmed:
		'{name} is busy: process {pid} holds its run lock and its start time is not recorded: if process {pid} is not running this cli, remove {lock}',
	notHeld: 'a landing of {name} was asked for without its run lock held: a programming error',
} as const
