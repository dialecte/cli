/** The lot the station tests record into: its index is the first four characters. */
export const STATION_LOT = '0171-repo-subscribe'
export const STATION_LOT_INDEX = '0171'

/** The folder of a workspace that links to its `.worktrees` folder (a lot's worktree named through it). */
export const LINKED_WORKTREES_FOLDER = 'linked-worktrees'

/** The station every case names unless it says another. */
export const STATION = 'implement'

/** The verdicts of the fixed list (spec 4, station events). */
export const VERDICTS: readonly string[] = [
	'approve',
	'back',
	'fix-then-repass',
	'fixed',
	'disagreed',
	'answered',
	'failed',
	'limit',
]

/** The word a table row gives where its end names the run of the last start: `withRunToken` fills it in. */
export const RUN_TOKEN = '{run}'
