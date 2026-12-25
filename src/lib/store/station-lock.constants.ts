/** The file of the station lock, in a lot's folder: held by `lot station start|end` while it decides and appends. */
export const STATION_LOCK_FILE = 'station.lock'

/** How long a station call waits for another one on the lot before it is refused. */
export const STATION_LOCK_WAIT_MS = 10_000

/** The lines of the station lock: `{verb}` the refusing verb, `{lot}` the lot, `{pid}` and `{started}` its holder, `{lock}` the lock file. */
export const STATION_LOCK_LINES = {
	busy: '{verb}: the stations of {lot} are locked by process {pid} (started {started}): wait for it or stop it, then run this again',
	busyUnconfirmed:
		'{verb}: the stations of {lot} are locked by process {pid} and its start time is not recorded: if process {pid} is not running this cli, remove {lock}',
} as const
