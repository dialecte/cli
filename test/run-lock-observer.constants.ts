/** How long the observer child keeps the record lock: past the verb's own listing, short of its 10 s lock wait. */
export const OBSERVER_HOLD_MS = 9_000

/** The file the observer child writes in its folder: the first line of the run lock it found (the holder's pid). */
export const OBSERVED_FILE = 'observed-run-lock'

/**
 * The observer's release: reads the run lock (`args[2]`) before it frees the record lock (`args[1]`), so the lock is
 * read while the verb under test still waits for its write. An absent run lock is written as an empty text.
 */
export const OBSERVE_THEN_RELEASE_SCRIPT = `
	const fs = await import('node:fs')
	const text = fs.existsSync(args[2]) ? fs.readFileSync(args[2], 'utf8') : ''
	writeFileSync(join(folder, '${OBSERVED_FILE}'), text.split('\\n')[0])
	const { releasePidLock } = await import(args[0])
	releasePidLock({ lockPath: args[1] })
`
