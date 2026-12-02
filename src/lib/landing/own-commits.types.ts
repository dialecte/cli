/** Writes one git config entry in `root` (`git config --replace-all key value`), or unsets it (`--unset-all`) when value is undefined; throws with git's message on failure. */
export type WriteGitConfigFunction = (params: {
	root: string
	key: string
	value: string | undefined
}) => void

/** What the tests inject into `installOwnCommitHook`: the git version read, the config writer, the pause between tries. */
export type OwnCommitHookSeams = {
	readGitVersion?: (params: { root: string }) => string
	writeGitConfig?: WriteGitConfigFunction
	/** SynchronousPause from src/lib/store/store.types.ts. */
	pause?: (milliseconds: number) => void
}

/** The hook entries git's configuration holds: each key with its values (`.event` is multi-valued). */
export type HookConfigEntries = ReadonlyMap<string, readonly string[]>

/** recorded: the log, the script and the six entries hold; else why not (a note for lot start). A kept live log after a config failure is recorded with the configFailedKept note. */
export type OwnCommitInstall = { recorded: true; note?: string } | { recorded: false; note: string }
